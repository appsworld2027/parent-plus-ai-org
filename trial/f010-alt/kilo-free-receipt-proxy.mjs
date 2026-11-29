import http from 'node:http';
import {createHash} from 'node:crypto';
import {appendFileSync} from 'node:fs';
const endpoint='https://ai-gateway.kilo.ai/api/v1',model='nvidia/nemotron-3-ultra-550b-a55b:free',receipts=process.argv[2];
const sha=s=>createHash('sha256').update(s).digest('hex');
const record=r=>appendFileSync(receipts,JSON.stringify(r)+'\n');
if(!receipts)throw Error('receipt path required');
const catalog=await fetch(endpoint+'/models',{redirect:'error',signal:AbortSignal.timeout(15000)});
const m=(await catalog.json()).data.find(x=>x.id===model);
if(!catalog.ok||!m||Number(m.pricing?.prompt)!==0||Number(m.pricing?.completion)!==0)throw Error('exact live zero-price model required');
const server=http.createServer(async(req,res)=>{
 const method=req.method,path=new URL(req.url,'http://127.0.0.1').pathname;
 if(method==='GET'&&path==='/v1/models'){res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({object:'list',data:[m]}));return;}
 if(method!=='POST'||path!=='/v1/chat/completions'){res.writeHead(404);res.end();return;}
 const receipt={model,scope:'anonymous Kilo transport receipt, exact model only',requestedModel:null,httpStatus:null,upstreamModel:null,usage:null,finishReason:null,streamDone:false};
 try {
  let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>2_000_000)throw Error('request too large');chunks.push(chunk);}
  const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));receipt.requestedModel=body.model;
  if(body.model!==model)throw Error('model outside exact qualified free ID');
  if(body.stream===true)body.stream_options={...(body.stream_options??{}),include_usage:true};
  const bytes=JSON.stringify(body);receipt.promptHash=sha(bytes);receipt.stream=body.stream===true;
  const upstream=await fetch(endpoint+'/chat/completions',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:bytes,signal:AbortSignal.timeout(120000)});
  receipt.httpStatus=upstream.status;
  if(!upstream.ok){const err=await upstream.text();receipt.failure='upstream-http-'+upstream.status;receipt.responseHash=sha(err);record(receipt);res.writeHead(upstream.status,{'content-type':'application/json'});res.end(err);return;}
  const hash=createHash('sha256');const decoder=new TextDecoder();let pending='';
  function event(line){
   if(!line.startsWith('data:'))return;const data=line.slice(5).trim();
   if(data==='[DONE]'){receipt.streamDone=true;return;}
   if(!data)return;
   const o=JSON.parse(data);
   if(o.model){if(o.model!==model)receipt.identityMismatch=true;receipt.upstreamModel=o.model;}
   if(o.usage)receipt.usage=o.usage;
   if(o.choices?.[0]?.finish_reason)receipt.finishReason=o.choices[0].finish_reason;
  }
  if(receipt.stream){
   res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache'});
   for await(const part of upstream.body){hash.update(part);res.write(part);pending+=decoder.decode(part,{stream:true});let i;while((i=pending.indexOf('\n'))!==-1){event(pending.slice(0,i).trimEnd());pending=pending.slice(i+1);}}
   pending+=decoder.decode();if(pending)event(pending.trimEnd());receipt.responseHash=hash.digest('hex');
  }else{
   const raw=await upstream.text();const o=JSON.parse(raw);receipt.upstreamModel=o.model;receipt.identityMismatch=o.model!==model;receipt.finishReason=o.choices?.[0]?.finish_reason;receipt.usage=o.usage;receipt.streamDone=true;receipt.responseHash=sha(raw);
   res.writeHead(200,{'content-type':'application/json'});res.write(raw);
  }
  receipt.verified=!receipt.identityMismatch&&receipt.upstreamModel===model&&receipt.usage?.cost!=null&&Number(receipt.usage.cost)===0&&receipt.streamDone&&['stop','tool_calls'].includes(receipt.finishReason);
  record(receipt);res.end();
 }catch(e){receipt.failure=String(e.message).slice(0,180);record(receipt);if(!res.headersSent)res.writeHead(502,{'content-type':'application/json'});res.end(JSON.stringify({error:{message:'free model audit proxy rejected request'}}));}
});
server.listen(8090,'127.0.0.1',()=>console.log('EXACT FREE MODEL AUDIT READY'));
