import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {selectKiloModels,strictFreeKilo} from './runner.mjs';
const endpoint='https://ai-gateway.kilo.ai/api/v1';
const request=JSON.parse(readFileSync('trial/f010-alt/kilo-catalogue-request.json','utf8'));
if(request.scope!=='catalogue-only-no-inference'||request.repository!=='appsworld2027/parent-plus-ai-org'||request.paidFallback!==false||request.modelCalls!==0)throw Error('unapproved catalogue diagnostic request');
const response=await fetch(endpoint+'/models',{redirect:'error',signal:AbortSignal.timeout(20000)});
if(!response.ok)throw Error('Kilo catalogue HTTP '+response.status);
const payload=await response.json();
if(!Array.isArray(payload.data))throw Error('Kilo catalogue schema missing data array');
const eligible=payload.data.filter(strictFreeKilo);
const selection=selectKiloModels(payload.data);
const family=id=>id.split('/')[0];
const distinct=eligible.filter(row=>family(row.id)!=='nvidia').map(row=>({id:row.id,family:family(row.id),prompt:row.pricing.prompt,completion:row.pricing.completion,contextLength:row.context_length??null}));
const result={
  scope:'live catalogue only; zero inference calls',
  checkedAt:new Date().toISOString(),
  httpStatus:response.status,
  catalogueCount:payload.data.length,
  exactZeroPriceCount:eligible.length,
  exactZeroPriceFamilies:[...new Set(eligible.map(row=>family(row.id)))],
  authorCandidates:selection.authors,
  reviewerCandidates:selection.reviewers,
  distinctNonNvidiaFreeCandidates:distinct,
  selectedModels:eligible.map(row=>({id:row.id,family:family(row.id),prompt:row.pricing.prompt,completion:row.pricing.completion,contextLength:row.context_length??null})),
  inferenceCalls:0,
  paidFallback:false,
  routePromoted:false,
  productionReady:false
};
mkdirSync('trial-output/kilo-catalogue-diagnostic',{recursive:true});
writeFileSync('trial-output/kilo-catalogue-diagnostic/result.json',JSON.stringify(result,null,2)+'\\n');
console.log(JSON.stringify(result));
