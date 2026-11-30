"""No-key FCC package calibration: real adapter, synthetic local HTTP provider.
Runs only in disposable --network none container. No real inference or eligibility.
"""
import hashlib
import http.client
import json
import os
import pathlib
import socket
import subprocess
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

MODEL = "openai/gpt-oss-120b"
CUSTOM = "custom_0123456789abcdef0123456789abcdef"
MARKER = "FRONTIER_OFFLINE_FIXTURE_ONLY"
PROMPT = "Return exactly the controller synthetic marker."
MOCK_PORT = 18765
FCC_PORT = 18082
OBSERVED = []
RAW_REQUESTS = []
LOCK = threading.Lock()

class MockProvider(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, value, status=200):
        raw = json.dumps(value).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        if self.path == "/v1/models":
            return self.reply({"object":"list","data":[{"id":MODEL,"object":"model","created":0,"owned_by":"synthetic-local"}]})
        self.reply({"error":"unexpected-mock-path"},404)

    def do_POST(self):
        if self.path != "/v1/chat/completions":
            return self.reply({"error":"unexpected-mock-path"},404)
        size = int(self.headers.get("Content-Length","0"))
        if size <= 0 or size > 98304:
            return self.reply({"error":"bounded-input"},400)
        raw = self.rfile.read(size)
        body = json.loads(raw)
        # Persist only synthetic request body in this disposable process.
        with LOCK:
            OBSERVED.append(body)
            RAW_REQUESTS.append(raw)
            count = len(OBSERVED)
        if count > 1:
            return self.reply({"error":{"message":"repeat request blocked"}},429)
        usage = {"prompt_tokens":12,"completion_tokens":4,"total_tokens":16}
        common = {"id":"chatcmpl-local-fixture","model":MODEL,"created":1}
        if body.get("stream") is True:
            chunks = [
                {**common,"object":"chat.completion.chunk","choices":[{"index":0,"delta":{"role":"assistant","content":MARKER},"finish_reason":None}]},
                {**common,"object":"chat.completion.chunk","choices":[{"index":0,"delta":{},"finish_reason":"stop"}],"usage":usage}
            ]
            data = ("".join("data: "+json.dumps(c)+"\n\n" for c in chunks)+"data: [DONE]\n\n").encode()
            self.send_response(200)
            self.send_header("Content-Type","text/event-stream")
            self.send_header("Content-Length",str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        else:
            self.reply({**common,"object":"chat.completion","choices":[{"index":0,"message":{"role":"assistant","content":MARKER},"finish_reason":"stop"}],"usage":usage})

def call_fcc():
    request = {"model":CUSTOM+"/"+MODEL,"messages":[{"role":"user","content":PROMPT}],"max_tokens":128,"stream":False}
    conn = http.client.HTTPConnection("127.0.0.1",FCC_PORT,timeout=30)
    try:
        conn.request("POST","/v1/messages",json.dumps(request).encode(),{"Content-Type":"application/json"})
        response = conn.getresponse()
        raw = response.read(196609)
        if len(raw)>196608:
            raise RuntimeError("bounded-adapter-response")
        return response.status,json.loads(raw)
    finally:
        conn.close()

def main():
    # Docker --network none is the actual enforced boundary, not a claim from FCC.
    if set(p.name for p in pathlib.Path("/sys/class/net").iterdir()) != {"lo"}:
        raise RuntimeError("unexpected-network-interface")
    home = pathlib.Path(tempfile.mkdtemp(prefix="fcc-offline-home-"))
    mock = ThreadingHTTPServer(("127.0.0.1",MOCK_PORT),MockProvider)
    thread = threading.Thread(target=mock.serve_forever,daemon=True)
    thread.start()
    custom = [{"provider_id":CUSTOM,"display_name":"Synthetic local mock only","base_url":f"http://127.0.0.1:{MOCK_PORT}/v1",
               "api_format":"openai_chat","api_keys":[],"model_ids":[MODEL]}]
    # Fresh HOME and explicit allowlisted environment. No actual keys.
    env = {"PATH":"/usr/local/bin:/usr/bin:/bin","HOME":str(home),"LANG":"C.UTF-8","PYTHONDONTWRITEBYTECODE":"1",
           "FCC_CUSTOM_PROVIDERS":json.dumps(custom),"MODEL":CUSTOM+"/"+MODEL,"HOST":"127.0.0.1","PORT":str(FCC_PORT),
           "PROVIDER_MAX_ATTEMPTS":"1","FCC_OPEN_BROWSER":"false"}
    log = home/"fcc.log"
    with log.open("wb") as out:
        process = subprocess.Popen(["fcc-server"],env=env,stdin=subprocess.DEVNULL,stdout=out,stderr=subprocess.STDOUT)
        try:
            deadline=time.monotonic()+40
            while time.monotonic()<deadline and process.poll() is None:
                try:
                    with socket.create_connection(("127.0.0.1",FCC_PORT),timeout=0.2):
                        break
                except OSError:
                    time.sleep(0.2)
            else:
                raise RuntimeError("fcc-local-startup-failed")
            status,result=call_fcc()
            calls=list(OBSERVED)
            body=calls[0] if calls else {}
            content=result.get("content",[]) if isinstance(result,dict) else []
            text="".join(x.get("text","") for x in content if x.get("type")=="text")
            msgs=body.get("messages")
            exact_prompt=msgs==[{"role":"user","content":PROMPT}]
            no_tools=not body.get("tools") and body.get("tool_choice") in (None,"none")
            contract_params={"model","messages","stream","max_tokens","max_completion_tokens","temperature","top_p","n",
                             "tools","tool_choice","parallel_tool_calls","reasoning_effort","include_reasoning","reasoning_format"}
            extra=sorted(set(body)-contract_params)
            limits=[body[k] for k in ("max_tokens","max_completion_tokens") if k in body]
            stream_request_shape=body.get("stream") is True and body.get("stream_options")=={"include_usage":True} and extra==["stream_options"]
            strict=bool(status==200 and len(calls)==1 and body.get("model")==MODEL and exact_prompt and body.get("stream") is False and
                        no_tools and not extra and len(limits)==1 and type(limits[0]) is int and 0<limits[0]<=8192 and
                        text==MARKER and result.get("stop_reason")=="end_turn" and len(content)==1 and content[0].get("type")=="text")
            report={"schema":1,"mode":"real-adapter-local-synthetic-mock","providerInferencePerformed":False,"qualified":False,
                    "networkInterfaces":["lo"],"providerPosts":len(calls),"requestedFccModel":CUSTOM+"/"+MODEL,
                    "mockObservedModel":body.get("model"),"mockObservedStream":body.get("stream"),"streamOptions":body.get("stream_options"),
                    "candidateStreamRequestShapeMatches":stream_request_shape,
                    "promptUnchanged":exact_prompt,"noUpstreamTools":no_tools,"upstreamExtraKeys":extra,"upstreamTokenLimits":limits,
                    "adapterHttpStatus":status,"adapterStopReason":result.get("stop_reason"),"adapterContentMatches":text==MARKER,
                    "rawMockRequestSha256":hashlib.sha256(RAW_REQUESTS[0]).hexdigest() if RAW_REQUESTS else None,
                    "strictObservationContractCompatible":strict,"billingVerified":False,"liveProviderIdentityVerified":False}
            print("FCC_OFFLINE_PROBE "+json.dumps(report,sort_keys=True),flush=True)
            if status!=200 or len(calls)!=1 or body.get("model")!=MODEL or text!=MARKER:
                raise RuntimeError("real-adapter-transport-calibration-failed")
            if not stream_request_shape:
                raise RuntimeError("candidate-stream-request-contract-differs-from-adapter")
            # A measured incompatible upstream shape is a successful diagnostic,
            # not a qualification or authorization to loosen the contract.
        finally:
            process.terminate()
            try:process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill();process.wait(timeout=5)
            mock.shutdown()
            if log.exists():
                # Logs contain only dummy local configuration. Keep bounded.
                print("FCC_OFFLINE_LOG_TAIL "+log.read_bytes()[-1200:].decode("utf-8","replace"),flush=True)
if __name__=="__main__":
    main()
