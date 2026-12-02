import http.client
import importlib.util
import io
import json
import pathlib
import threading
import unittest
import urllib.error
import urllib.request
from unittest import mock

KILO_MODEL = "recursive/flint-v1.0:free"

ROOT = pathlib.Path(__file__).resolve().parents[1]
SOURCE = ROOT / "trial" / "frontier-fcc-offline" / "controlled.py"
SPEC = importlib.util.spec_from_file_location("controlled_fcc_probe", SOURCE)
controlled = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(controlled)


class MultiProviderControlledTests(unittest.TestCase):
    def test_kilo_route_is_provider_neutral_and_requires_exact_free_model(self):
        self.assertEqual(controlled.ROUTES["kilo"], ())
        self.assertEqual(controlled.ENDPOINTS["kilo"], "https://ai-gateway.kilo.ai/api/v1")
        self.assertIsNone(controlled.KEY_ENVS["kilo"])
        self.assertEqual(controlled.selected_models("kilo", KILO_MODEL), (KILO_MODEL,))
        self.assertEqual(controlled.selected_models("kilo", "new-lab/model-v3:free"), ("new-lab/model-v3:free",))
        with self.assertRaises(ValueError):
            controlled.selected_models("kilo", "recursive/flint-v1.0")
        with self.assertRaises(ValueError):
            controlled.selected_models("kilo", "kilo-auto/free")

    def test_kilo_catalog_requires_exact_model_and_zero_input_output_price(self):
        model = KILO_MODEL
        catalog = {
            "data": [{
                "id": model,
                "pricing": {"prompt": "0", "completion": "0"},
                "supported_parameters": ["tools", "tool_choice"],
            }]
        }
        self.assertEqual(
            controlled.verify_zero_price_catalog(catalog, model),
            {"prompt": "0", "completion": "0"},
        )
        with self.assertRaises(ValueError):
            controlled.verify_zero_price_catalog(
                {"data": [{"id": model, "pricing": {"prompt": "0", "completion": "0.000001"}}]},
                model,
            )
        with self.assertRaises(ValueError):
            controlled.verify_zero_price_catalog(
                {"data": [{"id": "another/model:free", "pricing": {"prompt": "0", "completion": "0"}}]},
                model,
            )
        with self.assertRaises(ValueError):
            controlled.verify_zero_price_catalog(
                {"data": [{"id": model, "pricing": {"prompt": "0", "completion": "0"}, "supported_parameters": ["chat"]}]},
                model,
            )
        with self.assertRaises(ValueError):
            controlled.verify_zero_price_catalog(
                {"data": [{"id": model, "pricing": {"prompt": "0", "completion": "0"}}]},
                model,
            )

    def test_kilo_request_is_reconstructed_and_uses_bounded_max_tokens(self):
        model = KILO_MODEL
        request = {
            "model": model,
            "messages": [{"role": "user", "content": controlled.PROMPT}],
            "stream": True,
            "max_tokens": 128,
            "tools": [controlled.TOOL],
            "tool_choice": "required",
        }
        forwarded = controlled.validate_request(controlled.encode(request), model, "kilo")
        self.assertEqual(forwarded["model"], model)
        self.assertEqual(forwarded["max_tokens"], controlled.CAP)
        self.assertEqual(forwarded["n"], 1)
        self.assertNotIn("max_completion_tokens", forwarded)
        self.assertEqual(forwarded["tool_choice"], "required")
        self.assertEqual(forwarded["messages"], [{"role": "user", "content": controlled.PROMPT}])

    def test_kilo_synthetic_controls_pass_without_network(self):
        model = KILO_MODEL
        raw, billing = controlled.provider(
            {"model": model},
            None,
            provider_name="kilo",
            actual=False,
        )
        self.assertIsNone(billing)
        self.assertTrue(controlled.verify_sse(raw, model)["toolVerified"])
        self.assertEqual(controlled.negative_controls("kilo", KILO_MODEL), 17)
        self.assertEqual(controlled.negative_controls("groq"), 17)

    def test_zero_price_rejects_boolean_and_nonzero_values(self):
        self.assertFalse(controlled.zero_price(True))
        self.assertFalse(controlled.zero_price(False))
        self.assertTrue(controlled.zero_price("0"))
        self.assertTrue(controlled.zero_price(0))
        self.assertFalse(controlled.zero_price("0.000001"))
        for value in (None,""," ","0e0",[],{}):
            self.assertFalse(controlled.zero_price(value))
        item={"id":KILO_MODEL,"pricing":{"prompt":"0","completion":"0"},"supported_parameters":["tools","tool_choice"]}
        for rows in ([item,item],[{**item,"pricing":{**item["pricing"],"request":"0.01"}}]):
            with self.assertRaises(ValueError):
                controlled.verify_zero_price_catalog({"data":rows},KILO_MODEL)

    def test_sse_diagnostics_are_structural_and_never_include_raw_arguments(self):
        model = KILO_MODEL
        raw = controlled.make_sse(model)
        diagnostic = controlled.inspect_sse(raw, model)
        self.assertTrue(diagnostic["done"])
        self.assertEqual(diagnostic["observedModels"], [model, model, model, model])
        self.assertEqual(diagnostic["finishReasons"], ["tool_calls"])
        self.assertEqual(diagnostic["toolNames"], ["report_ready"])
        self.assertEqual(diagnostic["toolCallIds"], 1)
        self.assertEqual(diagnostic["usage"]["total_tokens"], 16)
        self.assertNotIn("raw", diagnostic)
        self.assertNotIn("arguments", diagnostic)
        self.assertEqual(diagnostic["choiceCounts"], [1, 1, 1, 0])
        self.assertEqual(diagnostic["choiceIndices"], [0, 0, 0])
        self.assertEqual(diagnostic["usageOnlyChunks"], 1)

    def test_sse_accepts_only_a_duplicate_empty_terminal_tool_marker(self):
        model = KILO_MODEL
        original = controlled.make_sse(model)
        chunks = []
        for line in original.splitlines():
            if not line.startswith(b"data: "):
                continue
            data = line[6:].strip()
            if data.lstrip().startswith(b"[DONE]"):
                continue
            chunks.append(controlled.exact_json(data.decode("utf-8")))
        chunks.insert(3, chunks[2])
        duplicate_terminal = b"".join(
            b"data: " + controlled.encode(chunk) + b"\n\n" for chunk in chunks
        ) + b"data: [DONE]\n\n"
        self.assertTrue(controlled.verify_sse(duplicate_terminal, model)["toolVerified"])

        chunks[3] = {
            **chunks[3],
            "choices": [{
                "index": 0,
                "delta": {"tool_calls": [{"index": 0, "function": {"arguments": "{}"}}]},
                "finish_reason": "tool_calls",
            }],
        }
        extra_tool_after_finish = b"".join(
            b"data: " + controlled.encode(chunk) + b"\n\n" for chunk in chunks
        ) + b"data: [DONE]\n\n"
        with self.assertRaises(ValueError):
            controlled.verify_sse(extra_tool_after_finish, model)

    def test_sse_accepts_identical_terminal_and_trailing_usage_only(self):
        model = controlled.ROUTES["groq"][0]
        usage = {"prompt_tokens": 12, "completion_tokens": 4, "total_tokens": 16}
        chunks = [
            controlled.exact_json(line[6:].decode("utf-8"))
            for line in controlled.make_sse(model).splitlines()
            if line.startswith(b"data: ") and not line[6:].lstrip().startswith(b"[DONE]")
        ]
        chunks[2] = {**chunks[2], "usage": usage}
        identical_repeat = b"".join(
            b"data: " + controlled.encode(chunk) + b"\n\n" for chunk in chunks
        ) + b"data: [DONE]\n\n"
        self.assertEqual(controlled.verify_sse(identical_repeat, model)["usage"], usage)
        self.assertEqual(controlled.inspect_sse(identical_repeat, model)["usageCount"], 2)

        mismatched = list(chunks)
        mismatched[3] = {**chunks[3], "usage": {"prompt_tokens": 12, "completion_tokens": 5, "total_tokens": 17}}
        mismatched_bytes = b"".join(
            b"data: " + controlled.encode(chunk) + b"\n\n" for chunk in mismatched
        ) + b"data: [DONE]\n\n"
        with self.assertRaises(ValueError):
            controlled.verify_sse(mismatched_bytes, model)

        premature = list(chunks)
        premature[0] = {**chunks[0], "usage": usage}
        premature[1] = {**chunks[1], "usage": usage}
        premature[2] = {k: v for k, v in chunks[2].items() if k != "usage"}
        premature_bytes = b"".join(
            b"data: " + controlled.encode(chunk) + b"\n\n" for chunk in premature
        ) + b"data: [DONE]\n\n"
        with self.assertRaises(ValueError):
            controlled.verify_sse(premature_bytes, model)

    def test_safe_error_code_maps_known_provider_failures(self):
        self.assertEqual(controlled.safe_error_code(ValueError("incomplete fixed tool evidence")), "tool_evidence_incomplete")
        self.assertEqual(controlled.safe_error_code(ValueError("provider model input/output price is not zero")), "nonzero_price")

    def test_provider_sets_explicit_non_urllib_user_agent(self):
        seen_headers = []
        model = controlled.ROUTES["groq"][0]
        sse = controlled.make_sse(model)

        class FakeResponse:
            status = 200
            def __enter__(self): return self
            def __exit__(self, *args): return False
            def read(self, n=-1): return sse

        class FakeOpener:
            def open(self, req, timeout=0):
                seen_headers.append(dict(req.header_items()))
                return FakeResponse()

        with mock.patch.object(urllib.request, "build_opener", return_value=FakeOpener()):
            raw, _ = controlled.provider({"model": model}, "dummy-key", provider_name="groq", actual=True)
        self.assertEqual(raw, sse)
        self.assertEqual(len(seen_headers), 1)
        self.assertEqual(seen_headers[0].get("User-agent"), controlled.PROBE_USER_AGENT)
        self.assertFalse(seen_headers[0].get("User-agent", "").startswith("Python-urllib"))

    def test_host_handler_records_http_status_without_body_on_http_error(self):
        model = controlled.ROUTES["groq"][0]
        record = {"attempts": 0}
        lock = threading.Lock()
        gate_cls = controlled.host_handler(model, "dummy-key", "groq", True, record, lock)
        err = urllib.error.HTTPError(
            "https://api.groq.com/openai/v1/chat/completions",
            403,
            "Forbidden",
            {},
            io.BytesIO(b'{"secret":"leak"}'),
        )
        req_body = controlled.encode({
            "model": model,
            "messages": [{"role": "user", "content": controlled.PROMPT}],
            "stream": True,
            "max_completion_tokens": 128,
            "tools": [controlled.TOOL],
            "tool_choice": "required",
        })
        server = controlled.ThreadingHTTPServer(("127.0.0.1", 0), gate_cls)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            with mock.patch.object(controlled, "provider", side_effect=err):
                c = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=5)
                c.request("POST", "/v1/chat/completions", req_body, {"Content-Type": "application/json"})
                res = c.getresponse()
                body = json.loads(res.read())
                c.close()
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=5)
        self.assertEqual(res.status, 400)
        self.assertEqual(body["error"]["message"], "controlled gateway rejected request")
        self.assertEqual(record["errorType"], "HTTPError")
        self.assertEqual(record["httpStatus"], 403)
        self.assertNotIn("secret", json.dumps(record))


if __name__ == "__main__":
    unittest.main()
