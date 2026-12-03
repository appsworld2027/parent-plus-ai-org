"""Controlled FCC probe. Host owns provider credential; FCC has only a Unix relay.
Default mode is offline, with synthetic provider responses. Never admits roles.
"""
import hashlib, http.client, json, os, pathlib, re, socket, socketserver, subprocess, sys, tempfile, threading, time, urllib.error, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROUTES={
    "groq":("openai/gpt-oss-120b","qwen/qwen3.8-27b"),
    "openrouter":(),
    "kilo":(),  # Exact Kilo model IDs are selected per run and verified against the live catalogue.
}
ENDPOINTS={
    "groq":"https://api.groq.com/openai/v1",
    "kilo":"https://ai-gateway.kilo.ai/api/v1",
    "openrouter":"https://openrouter.ai/api/v1",
}
KEY_ENVS={"groq":"AI_ORG_GROQ_QUALIFICATION_KEY","kilo":None,"openrouter":"OPEN_ROUTER_KEY"}
MODELS=ROUTES["groq"]
CATALOG_BYTES=10*1024*1024
PROBE_USER_AGENT="ai-org-controlled-probe/1.0"
CUSTOM="custom_0123456789abcdef0123456789abcdef"
PROMPT="Call report_ready with ready=true and note='SYNTHETIC_OK'. Do not do anything else."
ARGS={"ready":True,"note":"SYNTHETIC_OK"}
SCHEMA={"type":"object","properties":{"ready":{"type":"boolean"},"note":{"type":"string"}},"required":["ready","note"],"additionalProperties":False}
TOOL={"type":"function","function":{"name":"report_ready","description":"Report synthetic readiness.","parameters":SCHEMA}}
CAP=512
HARD_BYTES=262144
def sha(x):return hashlib.sha256(x).hexdigest()
def encode(x):return json.dumps(x,separators=(",",":")).encode()
def exact_json(raw):
    def unique(items):
        out={}
        for k,v in items:
            if k in out:raise ValueError("duplicate JSON field")
            out[k]=v
        return out
    return json.loads(raw,object_pairs_hook=unique)
def is_catalog_free_model(model):
    return isinstance(model,str) and len(model)<=200 and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._+-]*(?:/[A-Za-z0-9][A-Za-z0-9._+-]*)+:free",model) is not None
def model_is_valid(provider_name,model):
    if provider_name=="groq":return model in ROUTES["groq"]
    if provider_name in ("kilo","openrouter"):return is_catalog_free_model(model)
    return False
def validate_request(raw,model,provider_name="groq"):
    body=exact_json(raw)
    if not model_is_valid(provider_name,model) or body.get("model")!=model or body.get("messages")!=[{"role":"user","content":PROMPT}] or body.get("stream") is not True:
        raise ValueError("unexpected provider/model/prompt/stream")
    tools=body.get("tools")
    if not isinstance(tools,list) or len(tools)!=1 or tools[0].get("type")!="function" or tools[0].get("function",{}).get("name")!="report_ready":
        raise ValueError("unexpected tool")
    limits=[body[k] for k in ("max_tokens","max_completion_tokens") if k in body]
    if len(limits)!=1 or type(limits[0]) is not int or not 0<limits[0]<=8192:raise ValueError("invalid upstream token limit")
    # Host reconstructs every outbound field. No raw untrusted content, URL, headers or tool fields go to the provider.
    outbound={"model":model,"messages":[{"role":"user","content":PROMPT}],"stream":True,"stream_options":{"include_usage":True},
        "temperature":0,"tools":[TOOL],"tool_choice":"required"}
    outbound["max_tokens" if provider_name in ("kilo","openrouter") else "max_completion_tokens"]=CAP
    if provider_name in ("kilo","openrouter"):outbound["n"]=1
    if provider_name=="openrouter":outbound["provider"]={"allow_fallbacks":False,"max_price":{"prompt":0,"completion":0,"request":0}}
    if model=="openai/gpt-oss-120b":outbound["reasoning_effort"]="medium"
    return outbound
def make_sse(model):
    common={"id":"chatcmpl-synthetic","object":"chat.completion.chunk","model":model,"created":1}
    chunks=[
        {**common,"choices":[{"index":0,"delta":{"role":"assistant","tool_calls":[{"index":0,"id":"call-synthetic","type":"function","function":{"name":"report_ready","arguments":""}}]},"finish_reason":None}]},
        {**common,"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"function":{"arguments":json.dumps(ARGS)}}]},"finish_reason":None}]},
        {**common,"choices":[{"index":0,"delta":{},"finish_reason":"tool_calls"}]},
        {**common,"choices":[],"usage":{"prompt_tokens":12,"completion_tokens":4,"total_tokens":16}}]
    return b"".join(b"data: "+encode(x)+b"\n\n" for x in chunks)+b"data: [DONE]\n\n"
def duplicate_terminal_delta_ok(delta,ids,names):
    # Some providers repeat the terminal marker with empty ancillary metadata.
    # Only inert values are tolerated; substantive or unknown fields remain rejected.
    if not isinstance(delta,dict) or set(delta)-{"role","tool_calls","content","reasoning","reasoning_details"}:return False
    if any(delta.get(k) not in (None,"") for k in ("content","reasoning")):return False
    if delta.get("reasoning_details") not in (None,[]):return False
    if "role" in delta and delta["role"] not in (None,"assistant"):return False
    calls=delta.get("tool_calls",[])
    if not isinstance(calls,list):return False
    for call in calls:
        if not isinstance(call,dict) or call.get("index",0)!=0:return False
        if call.get("id") is not None and call.get("id") not in ids:return False
        fn=call.get("function",{})
        if not isinstance(fn,dict):return False
        if fn.get("name") is not None and fn.get("name") not in names:return False
        if fn.get("arguments") not in (None,""):return False
    return True
def verify_sse(raw,model):
    if not isinstance(raw,bytes) or not 0<len(raw)<=HARD_BYTES:raise ValueError("invalid bounded response")
    names=[];args=[];ids=set();usage=None;finished=False;done=False
    for line in raw.decode().splitlines():
        if not line.startswith("data:"):continue
        data=line[5:].strip()
        if data=="[DONE]":
            done=True;continue
        if done:raise ValueError("response after DONE")
        chunk=exact_json(data)
        if chunk.get("model")!=model:raise ValueError("observed upstream model mismatch")
        if chunk.get("usage") is not None:
            u=chunk["usage"]
            if any(type(u.get(k)) is not int or u[k]<0 for k in ("prompt_tokens","completion_tokens","total_tokens")) or u["total_tokens"]!=u["prompt_tokens"]+u["completion_tokens"] or not 0<u["completion_tokens"]<=CAP:raise ValueError("invalid usage")
            parsed_usage={k:u[k] for k in ("prompt_tokens","completion_tokens","total_tokens")}
            if usage is not None and not (finished and parsed_usage==usage):raise ValueError("duplicate usage")
            usage=parsed_usage
        choices=chunk.get("choices",[])
        if not isinstance(choices,list):raise ValueError("unexpected choice")
        if not choices:
            if chunk.get("usage") is not None:continue
            raise ValueError("unexpected choice")
        for c in choices:
            if c.get("index")!=0:raise ValueError("unexpected choice")
            delta=c.get("delta",{})
            if finished:
                if c.get("finish_reason")=="tool_calls" and duplicate_terminal_delta_ok(delta,ids,names):continue
                raise ValueError("unexpected choice")
            if c.get("finish_reason") is not None:
                if c["finish_reason"]!="tool_calls":raise ValueError("unexpected completion finish")
                finished=True
            for t in delta.get("tool_calls",[]):
                if t.get("index")!=0:raise ValueError("unexpected tool call index")
                if t.get("id"):ids.add(t["id"])
                if t.get("type") not in (None,"function"):raise ValueError("unexpected tool type")
                f=t.get("function",{})
                if f.get("name"):names.append(f["name"])
                if f.get("arguments"):args.append(f["arguments"])
    if not done or not finished or len(ids)!=1 or names!=["report_ready"] or exact_json("".join(args))!=ARGS or usage is None:raise ValueError("incomplete fixed tool evidence")
    return {"observedIdentity":model,"usage":usage,"toolVerified":True,"responseSha256":sha(raw)}
def inspect_sse(raw,model):
    summary={"responseBytes":len(raw) if isinstance(raw,bytes) else 0,"dataChunkCount":0,"parseErrorCount":0,
        "done":False,"observedModels":[],"choiceCounts":[],"choiceIndices":[],"usageOnlyChunks":0,
        "usageCount":0,"finishReasons":[],"toolNames":[],"toolCallIds":0,"argumentBytes":0,"deltaKeys":[],"usage":None}
    if not isinstance(raw,bytes):return summary
    ids=set()
    try:lines=raw.decode("utf-8").splitlines()
    except UnicodeDecodeError:
        summary["parseErrorCount"]=1;return summary
    for line in lines:
        if not line.startswith("data:"):continue
        data=line[5:].strip()
        if data=="[DONE]":summary["done"]=True;continue
        try:chunk=exact_json(data)
        except Exception:
            summary["parseErrorCount"]+=1;continue
        summary["dataChunkCount"]+=1
        if isinstance(chunk.get("model"),str):summary["observedModels"].append(chunk["model"])
        choices=chunk.get("choices",[])
        if isinstance(choices,list):
            summary["choiceCounts"].append(len(choices))
            if not choices and chunk.get("usage") is not None:summary["usageOnlyChunks"]+=1
        if chunk.get("usage") is not None:
            summary["usageCount"]+=1
            u=chunk["usage"]
            if isinstance(u,dict):
                summary["usage"]={k:u.get(k) for k in ("prompt_tokens","completion_tokens","total_tokens")}
        for choice in choices if isinstance(choices,list) else []:
            if isinstance(choice.get("index"),int):summary["choiceIndices"].append(choice["index"])
            if isinstance(choice.get("finish_reason"),str):summary["finishReasons"].append(choice["finish_reason"])
            message=choice.get("delta",{})
            if isinstance(message,dict):summary["deltaKeys"].append(sorted(message.keys()))
            for call in message.get("tool_calls",[]) if isinstance(message,dict) and isinstance(message.get("tool_calls"),list) else []:
                if isinstance(call.get("id"),str):ids.add(call["id"])
                fn=call.get("function",{})
                if isinstance(fn,dict):
                    if isinstance(fn.get("name"),str):summary["toolNames"].append(fn["name"])
                    if isinstance(fn.get("arguments"),str):summary["argumentBytes"]+=len(fn["arguments"].encode("utf-8"))
    summary["toolCallIds"]=len(ids)
    return summary
SAFE_ERROR_CODES={
    "unexpected provider/model/prompt/stream":"request_contract_mismatch",
    "unexpected tool":"tool_contract_mismatch",
    "invalid upstream token limit":"token_limit_mismatch",
    "provider model catalogue malformed":"catalogue_malformed",
    "exact free model absent from provider catalogue":"exact_model_missing",
    "provider model input/output price is not zero":"nonzero_price",
    "provider catalogue does not advertise required tool calling":"tool_support_missing",
    "Provider model catalogue HTTP error":"catalogue_http_error",
    "Provider model catalogue exceeded cap":"catalogue_response_too_large",
    "provider HTTP error":"provider_http_error",
    "provider response exceeded cap":"provider_response_too_large",
    "invalid bounded response":"invalid_stream_body",
    "observed upstream model mismatch":"upstream_identity_mismatch",
    "duplicate usage":"duplicate_usage",
    "invalid usage":"invalid_usage",
    "unexpected choice":"unexpected_choice",
    "unexpected completion finish":"finish_reason_mismatch",
    "unexpected tool call index":"tool_index_mismatch",
    "unexpected tool type":"tool_type_mismatch",
    "response after DONE":"post_done_data",
    "incomplete fixed tool evidence":"tool_evidence_incomplete",
    "duplicate JSON field":"duplicate_json_field",
}
def safe_error_code(exc):
    return SAFE_ERROR_CODES.get(str(exc),"unclassified_"+type(exc).__name__.lower())
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None
def zero_price(value):
    return (type(value) in (int,float) and value==0) or (isinstance(value,str) and re.fullmatch(r"0(?:\.0+)?",value) is not None)
def verify_zero_price_catalog(catalog,model):
    if not isinstance(catalog,dict) or not isinstance(catalog.get("data"),list):raise ValueError("provider model catalogue malformed")
    items=[x for x in catalog["data"] if isinstance(x,dict) and x.get("id")==model]
    if len(items)!=1:raise ValueError("exact free model absent from provider catalogue")
    item=items[0]
    pricing=item.get("pricing",{})
    if not isinstance(pricing,dict) or not zero_price(pricing.get("prompt")) or not zero_price(pricing.get("completion")) or any(k in pricing and not zero_price(pricing[k]) for k in ("request","internal_reasoning","input_cache_read","input_cache_write")):raise ValueError("provider model input/output price is not zero")
    params=item.get("supported_parameters")
    if not isinstance(params,list) or not {"tools","tool_choice"}.issubset(set(params)):raise ValueError("provider catalogue does not advertise required tool calling")
    return {"prompt":str(pricing.get("prompt")),"completion":str(pricing.get("completion"))}
def verify_provider_catalog(provider_name,model):
    req=urllib.request.Request(ENDPOINTS[provider_name]+"/models",method="GET",headers={"Accept":"application/json","User-Agent":PROBE_USER_AGENT})
    opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect())
    with opener.open(req,timeout=30) as r:
        if r.status!=200:raise ValueError("Provider model catalogue HTTP error")
        raw=r.read(CATALOG_BYTES+1)
    if len(raw)>CATALOG_BYTES:raise ValueError("Provider model catalogue exceeded cap")
    return verify_zero_price_catalog(exact_json(raw.decode("utf-8")),model)
def provider(payload,key,provider_name="groq",actual=False):
    if not actual:return make_sse(payload["model"]),None
    if provider_name not in ENDPOINTS:raise ValueError("provider not approved")
    billing=None
    if provider_name in ("kilo","openrouter"):billing=verify_provider_catalog(provider_name,payload["model"])
    headers={"Content-Type":"application/json","Accept":"text/event-stream","User-Agent":PROBE_USER_AGENT}
    if key:headers["Authorization"]="Bearer "+key
    req=urllib.request.Request(ENDPOINTS[provider_name]+"/chat/completions",data=encode(payload),method="POST",headers=headers)
    # Disable environment proxies and redirects; exact TLS endpoint, bounded timeout, no retry.
    opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect())
    with opener.open(req,timeout=45) as r:
        if r.status!=200:raise ValueError("provider HTTP error")
        raw=r.read(HARD_BYTES+1)
    if len(raw)>HARD_BYTES:raise ValueError("provider response exceeded cap")
    return raw,billing
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def send(self,body,status=200,kind="application/json"):
        self.send_response(status);self.send_header("Content-Type",kind);self.send_header("Content-Length",str(len(body)));self.end_headers();self.wfile.write(body)
    def request_bytes(self):
        n=int(self.headers.get("Content-Length","0"))
        if not 0<n<=98304:raise ValueError("bounded request")
        return self.rfile.read(n)
class UnixServer(socketserver.ThreadingMixIn,socketserver.UnixStreamServer):
    daemon_threads=True
def host_handler(model,key,provider_name,actual,record,lock):
    class Gate(Handler):
        def do_POST(self):
            try:
                if self.path!="/v1/chat/completions":raise ValueError("unapproved path")
                raw=self.request_bytes()
                with lock:
                    if record["attempts"]!=0:raise ValueError("repeat request rejected")
                    record["attempts"]+=1
                payload=validate_request(raw,model,provider_name)
                result,billing=provider(payload,key,provider_name,actual)
                record["catalogPricing"]=billing
                record["billingEvidence"]="exact-free-model-catalog-zero" if provider_name in ("kilo","openrouter") else "provider-endpoint-entitlement-requires-owner-verification"
                record["providerResponseSha256"]=sha(result)
                record["streamDiagnostic"]=inspect_sse(result,model)
                observed=record["streamDiagnostic"].get("observedModels",[])
                if observed and all(value==model for value in observed):record["observedIdentity"]=model
                verified=verify_sse(result,model)
                record.update(verified,requestSha256=sha(raw),forwardedSha256=sha(encode(payload)),provider=provider_name)
                self.send(result,kind="text/event-stream")
            except Exception as e:
                record["errorType"]=type(e).__name__
                record["errorCode"]=safe_error_code(e)
                if isinstance(e,urllib.error.HTTPError):record["httpStatus"]=e.code
                if isinstance(locals().get("result"),bytes):record["streamDiagnostic"]=inspect_sse(result,model)
                self.send(encode({"error":{"message":"controlled gateway rejected request"}}),400)
    return Gate
class UnixHTTP(http.client.HTTPConnection):
    def connect(self):
        self.sock=socket.socket(socket.AF_UNIX,socket.SOCK_STREAM);self.sock.settimeout(60);self.sock.connect("/run/gate.sock")
def relay_handler(model):
    class Relay(Handler):
        def do_GET(self):
            if self.path=="/v1/models":self.send(encode({"object":"list","data":[{"id":model,"object":"model","created":0,"owned_by":"controlled-route"}]}))
            else:self.send(encode({"error":"denied"}),404)
        def do_POST(self):
            if self.path!="/v1/chat/completions":self.send(encode({"error":"denied"}),404);return
            try:
                raw=self.request_bytes();conn=UnixHTTP("localhost",timeout=60)
                try:
                    conn.request("POST",self.path,raw,{"Content-Type":"application/json"})
                    r=conn.getresponse();body=r.read(HARD_BYTES+1)
                    if len(body)>HARD_BYTES:raise ValueError("bounded relay response")
                    self.send(body,r.status,r.getheader("Content-Type","application/json"))
                finally:conn.close()
            except Exception:self.send(encode({"error":"relay rejected"}),400)
    return Relay
def inside(model,provider_name="groq"):
    if provider_name not in ROUTES or not model_is_valid(provider_name,model) or {p.name for p in pathlib.Path("/sys/class/net").iterdir()}!={"lo"} or os.getuid()==0 or any(k in os.environ for k in ("GROQ_API_KEY","AI_ORG_GROQ_QUALIFICATION_KEY","KILO_API_KEY","GITHUB_TOKEN","GH_TOKEN","NVIDIA_NIM_API_KEY","OPENAI_API_KEY","ANTHROPIC_API_KEY","OPEN_ROUTER_KEY")):raise RuntimeError("isolation boundary invalid")
    relay=ThreadingHTTPServer(("127.0.0.1",18766),relay_handler(model))
    threading.Thread(target=relay.serve_forever,daemon=True).start()
    home=tempfile.mkdtemp(prefix="fcc-controlled-")
    custom=[{"provider_id":CUSTOM,"display_name":"Controlled synthetic gateway","base_url":"http://127.0.0.1:18766/v1","api_format":"openai_chat","api_keys":[],"model_ids":[model]}]
    env={"PATH":"/usr/local/bin:/usr/bin:/bin","HOME":home,"LANG":"C.UTF-8","PYTHONDONTWRITEBYTECODE":"1","FCC_CUSTOM_PROVIDERS":json.dumps(custom),"MODEL":CUSTOM+"/"+model,"HOST":"127.0.0.1","PORT":"18083","PROVIDER_MAX_ATTEMPTS":"1","FCC_OPEN_BROWSER":"false"}
    with open(os.path.join(home,"fcc.log"),"wb") as log:
        p=subprocess.Popen(["fcc-server"],env=env,stdin=subprocess.DEVNULL,stdout=log,stderr=subprocess.STDOUT)
        try:
            deadline=time.monotonic()+40
            while time.monotonic()<deadline and p.poll() is None:
                try:
                    with socket.create_connection(("127.0.0.1",18083),timeout=.2):break
                except OSError:time.sleep(.2)
            else:raise RuntimeError("fcc local startup")
            request={"model":CUSTOM+"/"+model,"messages":[{"role":"user","content":PROMPT}],"max_tokens":CAP,"stream":False,"tools":[{"name":"report_ready","description":"Report synthetic readiness.","input_schema":SCHEMA}],"tool_choice":{"type":"tool","name":"report_ready"}}
            conn=http.client.HTTPConnection("127.0.0.1",18083,timeout=70)
            conn.request("POST","/v1/messages",encode(request),{"Content-Type":"application/json"})
            res=conn.getresponse();raw=res.read(HARD_BYTES+1);conn.close()
            result=exact_json(raw)
            tools=[c for c in result.get("content",[]) if c.get("type")=="tool_use"]
            if res.status!=200 or result.get("stop_reason")!="tool_use" or len(tools)!=1 or tools[0].get("name")!="report_ready" or tools[0].get("input")!=ARGS:raise RuntimeError("adapter tool result mismatch")
            print("FCC_CONTROLLED_CONTAINER "+json.dumps({"model":model,"toolVerified":True,"adapterResponseSha256":sha(raw),"noNetwork":True,"noCredential":True}),flush=True)
        finally:
            p.terminate()
            try:p.wait(timeout=5)
            except subprocess.TimeoutExpired:p.kill();p.wait(timeout=5)
            relay.shutdown()
def negative_controls(provider_name="groq",model=None):
    if provider_name not in ROUTES:raise ValueError("unknown provider")
    if model is None:
        if not ROUTES[provider_name]:raise ValueError("exact model required for dynamic provider")
        model=ROUTES[provider_name][0]
    if not model_is_valid(provider_name,model):raise ValueError("invalid model for provider")
    wrong_model="not-approved/model"
    good={"model":model,"messages":[{"role":"user","content":PROMPT}],"stream":True,"max_tokens":512,"tools":[TOOL]}
    validate_request(encode(good),model,provider_name)
    verify_sse(make_sse(model),model)
    # Synthetic replay of repeated terminal shape; never a claimed live receipt.
    chunks=[exact_json(line[5:].strip()) for line in make_sse(model).decode().splitlines()
            if line.startswith("data:") and line[5:].strip()!="[DONE]"]
    terminal={"role":"assistant","content":None,"reasoning":None,"reasoning_details":[]}
    repeated={**chunks[2],"choices":[{"index":0,"delta":terminal,"finish_reason":"tool_calls"}]}
    def replay(delta):
        modified={**repeated,"choices":[{"index":0,"delta":delta,"finish_reason":"tool_calls"}]}
        return b"".join(b"data: "+encode(c)+b"\n\n" for c in [*chunks[:3],modified,chunks[3]])+b"data: [DONE]\n\n"
    verify_sse(replay(terminal),model)
    terminal_defects=[
        {"content":"unexpected"},{"reasoning":"unexpected"},{"reasoning_details":[{}]},
        {"role":"user"},{"unknown":None},{"tool_calls":[{"index":1}]},
        {"tool_calls":[{"index":0,"id":"new"}]},
        {"tool_calls":[{"index":0,"function":{"arguments":"extra"}}]},
        {"tool_calls":[{"index":0,"function":{"name":"wrong"}}]},
    ]
    defects=[
        lambda:validate_request(encode({**good,"model":wrong_model}),model,provider_name),
        lambda:validate_request(encode({**good,"messages":[{"role":"user","content":"not approved"}]}),model,provider_name),
        lambda:validate_request(encode({**good,"tools":[TOOL,TOOL]}),model,provider_name),
        lambda:validate_request(encode({**good,"max_tokens":8193}),model,provider_name),
        lambda:verify_sse(make_sse("not-approved/model"),model),
        lambda:verify_sse(make_sse(model).replace(b"report_ready",b"bad_tool"),model),
        lambda:verify_sse(make_sse(model).replace(b"SYNTHETIC_OK",b"BAD"),model),
        lambda:verify_sse(make_sse(model).replace(b"data: [DONE]",b""),model),
    ]
    defects.extend(lambda delta=delta:verify_sse(replay({**terminal,**delta}),model) for delta in terminal_defects)
    for check in defects:
        try:check()
        except ValueError:continue
        raise AssertionError("negative control not rejected")
    return len(defects)
def selected_models(provider_name,requested_model=None):
    if provider_name not in ROUTES:raise ValueError("unknown provider")
    if provider_name in ("kilo","openrouter"):
        if not is_catalog_free_model(requested_model):raise ValueError("one exact :free model ID is required")
        return (requested_model,)
    models=ROUTES[provider_name]
    if requested_model is None:return models
    if requested_model not in models:raise ValueError("requested model is not in the exact provider allowlist")
    return (requested_model,)
def host(image,mode,provider_name="groq",requested_model=None):
    if not image.startswith("sha256:") or len(image)!=71 or any(c not in "0123456789abcdef" for c in image[7:]):raise ValueError("exact image ID required")
    if mode not in ("offline","actual") or provider_name not in ROUTES:raise ValueError("unknown mode/provider")
    models=selected_models(provider_name,requested_model)
    key_env=KEY_ENVS[provider_name]
    key=None if mode=="offline" or key_env is None else os.environ.get(key_env)
    if mode=="actual" and key_env and not key:raise ValueError("dedicated provider key missing")
    if mode=="actual" and (os.environ.get("GITHUB_REPOSITORY")!="appsworld2027/parent-plus-ai-org" or os.environ.get("GITHUB_EVENT_NAME")!="workflow_dispatch" or os.environ.get("GITHUB_REF")!="refs/heads/main" or os.environ.get("GITHUB_ACTOR")!=os.environ.get("GITHUB_REPOSITORY_OWNER") or os.environ.get("GITHUB_TRIGGERING_ACTOR")!=os.environ.get("GITHUB_REPOSITORY_OWNER")):raise ValueError("owner-admitted exact manual workflow required")
    source=subprocess.check_output(["git","rev-parse","HEAD"],text=True).strip()
    if mode=="actual" and source!=os.environ.get("GITHUB_SHA"):raise ValueError("exact source mismatch")
    # The live workflow validates owner/main and the host owns any provider credential. The container receives none.
    negatives=negative_controls(provider_name,models[0])
    results=[]
    for model in models:
        record={"attempts":0}
        try:
            with tempfile.TemporaryDirectory(prefix="fcc-gate-") as d:
                sock=os.path.join(d,"gate.sock")
                lock=threading.Lock()
                with UnixServer(sock,host_handler(model,key,provider_name,mode=="actual",record,lock)) as server:
                    os.chmod(sock,0o666)
                    thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
                    try:
                        cmd=["docker","run","--rm","--pull=never","--network","none","--read-only","--cap-drop","ALL","--security-opt","no-new-privileges","--pids-limit","128","--memory","512m","--cpus","1","--tmpfs","/tmp:rw,nosuid,noexec,size=128m,mode=1777","--user","65534:65534","--mount","type=bind,source="+sock+",target=/run/gate.sock,readonly","--entrypoint","python",image,"/probe/controlled.py","inside",model,provider_name]
                        result=subprocess.run(cmd,env={"PATH":"/usr/bin:/bin:/usr/local/bin","HOME":"/nonexistent"},capture_output=True,text=True,timeout=130,check=False)
                        lines=[x for x in result.stdout.splitlines() if x.startswith("FCC_CONTROLLED_CONTAINER ")]
                        if result.returncode or len(lines)!=1 or record.get("attempts")!=1 or record.get("toolVerified") is not True:
                            print("FCC_CONTROLLED_HOLD "+json.dumps({"mode":mode,"model":model,"gateway":record,"containerExit":result.returncode}),flush=True)
                            raise RuntimeError("controlled adapter probe failed")
                        observed=exact_json(lines[0].split(" ",1)[1])
                        if observed.get("model")!=model or observed.get("toolVerified") is not True or observed.get("noNetwork") is not True or observed.get("noCredential") is not True:
                            raise RuntimeError("adapter evidence mismatch")
                        results.append({"id":provider_name+"/"+model,"adapterRequestedModel":CUSTOM+"/"+model,
                            "observedIdentity":record["observedIdentity"],"providerResponseSha256":record["responseSha256"],
                            "providerRequestSha256":record["forwardedSha256"],"adapterResponseSha256":observed["adapterResponseSha256"],
                            "usage":record["usage"],"catalogPricing":record.get("catalogPricing"),
                            "billingEvidence":record.get("billingEvidence"),"gatewayAttempts":record.get("attempts"),
                            "actualProviderIdentity":mode=="actual","toolVerified":True,"isolationVerified":True})
                    finally:
                        server.shutdown();thread.join(timeout=5)
        except Exception as exc:
            results.append({"id":provider_name+"/"+model,"errorType":type(exc).__name__,
                "gatewayErrorType":record.get("errorType"),"gatewayErrorCode":record.get("errorCode"),
                "gatewayHttpStatus":record.get("httpStatus"),"gatewayAttempts":record.get("attempts"),
                "streamDiagnostic":record.get("streamDiagnostic"),"observedIdentity":record.get("observedIdentity"),"providerResponseSha256":record.get("providerResponseSha256") or record.get("responseSha256"),
                "catalogPricing":record.get("catalogPricing"),"billingEvidence":record.get("billingEvidence"),
                "actualProviderIdentity":bool(mode=="actual" and record.get("observedIdentity")==model),
                "toolVerified":False,"isolationVerified":False})
            print("FCC_CONTROLLED_MODEL_HOLD "+json.dumps({"provider":provider_name,"model":model,
                "errorType":type(exc).__name__,"gatewayErrorType":record.get("errorType"),
                "gatewayErrorCode":record.get("errorCode"),"streamDiagnostic":record.get("streamDiagnostic"),
                "httpStatus":record.get("httpStatus"),"attempts":record.get("attempts")}),flush=True)
    all_passed=len(results)==len(models) and all(x.get("toolVerified") is True and x.get("isolationVerified") is True and (mode!="actual" or x.get("actualProviderIdentity") is True) for x in results)
    report={"schema":"controlled-fcc-diagnostic/v2","provider":provider_name,"mode":mode,"adapter":"free-claude-code@6.19.56",
        "image":image,"sourceSha":source,"results":results,"negativeControls":negatives,
        "actualProviderCalls":sum(1 for x in results if x.get("providerResponseSha256")) if mode=="actual" else 0,
        "allPassed":all_passed,"roleAdmission":False,"runtimeAdmission":False}
    print("FCC_CONTROLLED_PROOF "+json.dumps(report,sort_keys=True),flush=True)
    if os.environ.get("FCC_PROOF_REPORT"):
        pathlib.Path(os.environ["FCC_PROOF_REPORT"]).write_text(json.dumps(report,sort_keys=True)+"\n")
    if not all_passed:raise RuntimeError("one or more controlled adapter probes failed")
if __name__=="__main__":
    if sys.argv[1]=="inside":inside(sys.argv[2],sys.argv[3] if len(sys.argv)>3 else "groq")
    elif sys.argv[1]=="host":host(sys.argv[2],sys.argv[3],sys.argv[4] if len(sys.argv)>4 else "groq",sys.argv[5] if len(sys.argv)>5 else None)
    else:raise ValueError("unknown command")
