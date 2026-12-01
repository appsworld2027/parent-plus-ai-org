import importlib.util
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
SOURCE = ROOT / "trial" / "frontier-fcc-offline" / "controlled.py"
SPEC = importlib.util.spec_from_file_location("controlled_fcc_probe", SOURCE)
controlled = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(controlled)


class MultiProviderControlledTests(unittest.TestCase):
    def test_kilo_route_is_exact_and_free_pinned(self):
        self.assertEqual(
            controlled.ROUTES["kilo"],
            ("nvidia/nemotron-3.5-super-vl:free", "baidu/ernie-5.5-flash-preview:free"),
        )
        self.assertTrue(all(model.endswith(":free") for model in controlled.ROUTES["kilo"]))
        self.assertEqual(
            controlled.ENDPOINTS["kilo"],
            "https://ai-gateway.kilo.ai/api/v1",
        )
        self.assertIsNone(controlled.KEY_ENVS["kilo"])

    def test_kilo_catalog_requires_exact_model_and_zero_input_output_price(self):
        model = controlled.ROUTES["kilo"][0]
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

    def test_kilo_request_is_reconstructed_and_uses_bounded_max_tokens(self):
        model = controlled.ROUTES["kilo"][0]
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
        self.assertNotIn("max_completion_tokens", forwarded)
        self.assertEqual(forwarded["tool_choice"], "required")
        self.assertEqual(forwarded["messages"], [{"role": "user", "content": controlled.PROMPT}])

    def test_kilo_synthetic_controls_pass_without_network(self):
        model = controlled.ROUTES["kilo"][0]
        raw, billing = controlled.provider(
            {"model": model},
            None,
            provider_name="kilo",
            actual=False,
        )
        self.assertIsNone(billing)
        self.assertTrue(controlled.verify_sse(raw, model)["toolVerified"])
        self.assertEqual(controlled.negative_controls("kilo"), 8)

    def test_zero_price_rejects_boolean_and_nonzero_values(self):
        self.assertFalse(controlled.zero_price(True))
        self.assertFalse(controlled.zero_price(False))
        self.assertTrue(controlled.zero_price("0"))
        self.assertTrue(controlled.zero_price(0))
        self.assertFalse(controlled.zero_price("0.000001"))


if __name__ == "__main__":
    unittest.main()
