// Trial-only anonymous zero-cost Kilo adapter. No credentials, no paid fallback.
import {sha} from '../nim-per-file/transport.mjs';
const endpoint='https://ai-gateway.kilo.ai/api/v1';
export function strictFreeKilo(row,allowed){
 const p=row?.pricing;
 return Array.isArray(allowed)&&allowed.includes(row?.id)&&typeof row.id==='string'&&row.id.endsWith(':free')&&p&&typeof p==='object'&&Object.hasOwn(p,'prompt')&&Object.hasOwn(p,'completion')&&Object.values(p).every(v=>v!==null&&v!==''&&Number.isFinite(Number(v))&&Number(v)===0);
}
export async function verifiedKiloCatalogue(allowed){
 const response=await fetch(endpoint+'/models',{redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error('catalogue-http-'+response.status);
 const body=await response.json(),rows=(Array.isArray(body.data)?body.data:[]).filter(x=>strictFreeKilo(x,allowed));
 if(!allowed.every(id=>rows.some(x=>x.id===id)))throw Error('exact anonymous zero-price route unavailable');
 return rows.map(x=>({id:x.id,pricing:x.pricing}));
}
export function validateKiloResponse(x,raw,status,requested){
 const u=x?.usage,c=x?.choices?.[0],base={httpStatus:status,responseHash:sha(raw),reportedModel:x?.model??null,finishReason:c?.finish_reason??null,content:c?.message?.content,usage:u&&typeof u==='object'?Object.fromEntries(['prompt_tokens','completion_tokens','total_tokens','cost'].filter(k=>u[k]!=null&&Number.isFinite(Number(u[k]))).map(k=>[k,Number(u[k])])):null};
 if(!u||u.cost===null||u.cost===undefined||u.cost===''||!Number.isFinite(Number(u.cost))||Number(u.cost)!==0||
    (u.cost_details&&Object.entries(u.cost_details).some(([k,v])=>/cost/i.test(k)&&v!=null&&Number(v)!==0)))return {...base,failure:'missing-or-nonzero-provider-cost'};
 if(x?.model!==requested||c?.finish_reason!=='stop'||typeof c?.message?.content!=='string'||!c.message.content.trim()||c?.message?.tool_calls?.length)return {...base,failure:'identity-finish-or-artifact'};
 return base;
}
export async function invokeFreeKilo({allowed,model,prompt,maxTokens,disableThinking=false,jsonObject=false}){
 if(!allowed.includes(model)||!model.endsWith(':free')||typeof prompt!=='string'||!prompt.trim()||!Number.isSafeInteger(maxTokens)||maxTokens<64||maxTokens>3600||typeof disableThinking!=='boolean'||typeof jsonObject!=='boolean')throw Error('invalid bounded anonymous route');
 const body={model,messages:[{role:'user',content:'Synthetic fictional AI Org task only. No tools or external access. Return only exact requested artifact, no wrapper or fences. '+prompt}],temperature:0.1,max_tokens:maxTokens,stream:false};
 if(disableThinking)body.chat_template_kwargs={enable_thinking:false};
 if(jsonObject)body.response_format={type:'json_object'};
 let res;try{res=await fetch(endpoint+'/chat/completions',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(300000)})}catch{return {failure:'transport-or-timeout'}}
 if(!res.ok)return {httpStatus:res.status,failure:'http-'+res.status};
 const raw=await res.text();if(Buffer.byteLength(raw)>500000)return {httpStatus:res.status,failure:'response-too-large'};
 let x;try{x=JSON.parse(raw)}catch{return {httpStatus:res.status,responseHash:sha(raw),failure:'invalid-provider-json'}}
 return validateKiloResponse(x,raw,res.status,model);
}
