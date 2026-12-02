// Fail closed before any real-product pilot inference. A configured route alone is not eligibility.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const ROUTES = ['groq/openai/gpt-oss-120b','groq/qwen/qwen3.8-27b'];
const FREE_PROVIDERS = new Set(['groq','nvidia','opencode','openrouter','kilo']);
const CATALOG=JSON.parse(readFileSync(new URL('../../governance/AUTONOMY_POLICY.json',import.meta.url),'utf8')).execution.providerPolicy.freeFallbackCatalog;
const EXACT_MODELS=new Set([...CATALOG.builderFallbackChain,...CATALOG.reviewerFallbackChain]);
// Only the actual pinned FCC adapter is currently approved for a runtime receipt.
// Other adapter implementations remain candidates until pinned and independently qualified.
const ADAPTER_PINS=Object.freeze({groq:'free-claude-code@6.19.56',nvidia:'free-claude-code@6.19.56',openrouter:'free-claude-code@6.19.56',kilo:'free-claude-code@6.19.56',opencode:'opencode-cli@2.4.3'});
const SHA=/^[a-f0-9]{64}$/;
const SAFE_REF=/^https:\/\/(?:github\.com\/appsworld2027\/parent-plus-ai-org\/actions\/runs\/\d+(?:\/artifacts\/\d+)?|github\.com\/appsworld2027\/parent-plus-ai-org\/issues\/\d+(?:#issuecomment-\d+)?|console\.groq\.com\/[A-Za-z0-9/_-]+|build\.nvidia\.com\/[A-Za-z0-9/_-]+|openrouter\.ai\/[A-Za-z0-9/_-]+|kilocode\.ai\/[A-Za-z0-9/_-]+|opencode\.ai\/[A-Za-z0-9/_-]+)$/;
function requireEvidence(x, label) { if (typeof x!=='string' || !SAFE_REF.test(x)) throw new Error('Missing or invalid '+label+' evidence reference'); }
function validateWindow(verifiedAt, expiresAt, now) {
  const verified=Date.parse(verifiedAt), expiry=Date.parse(expiresAt);
  if(!Number.isFinite(verified)||!Number.isFinite(expiry)||verified>now||now>=expiry||expiry-verified>30*86400000) throw new Error('Expired, future or invalid eligibility receipt');
}
function validateRouteEvidence(r, expectedPrefix) {
  if(!r||typeof r.id!=='string'||!r.id.startsWith(expectedPrefix+'/')) throw new Error('Missing or mismatched route id for '+expectedPrefix);
  if((expectedPrefix==='openrouter'||expectedPrefix==='kilo')&&!r.id.endsWith(':free')) throw new Error('Non-free model rejected for '+expectedPrefix+': '+r.id);
  const expectedObserved=r.id.slice(expectedPrefix.length+1);
  if(r.observedIdentity!==expectedObserved||r.toolArtifactVerified!==true||r.syntheticQualificationPassed!==true||!SHA.test(r.receiptSha256??'')) throw new Error('Missing observed identity/tool/qualification evidence for '+r.id);
  requireEvidence(r.run,'native synthetic qualification run');
  if(r.adapterQualificationPassed!==true||r.adapterObservedIdentity!==expectedObserved||!SHA.test(r.adapterReceiptSha256??'')||r.adapterReceiptSha256===r.receiptSha256) throw new Error('Missing independent actual adapter qualification for '+r.id);
  requireEvidence(r.adapterRun,'actual adapter qualification run');
  if(r.adapterRun===r.run) throw new Error('Native and adapter receipts must be separate evidence for '+r.id);
}
export function checkEligibility(raw, now=Date.now()) {
  if(typeof raw!=='string'||!raw.trim()) throw new Error('No current free-model eligibility receipt; inference blocked');
  let x; try { x=JSON.parse(raw); } catch { throw new Error('Malformed model eligibility receipt'); }
  if(!x||typeof x!=='object'||Array.isArray(x)||x.schema!=='course-provider-eligibility/v1'||x.provider!=='groq'||x.adapter!=='free-claude-code@6.19.56') throw new Error('Wrong receipt schema/provider/adapter');
  if(x.billingGuard!=='provider-enforced-no-charge'||x.paidFallback!==false||x.dataClass!=='public-source-and-synthetic-only'||x.privateOrCustomerData!==false) throw new Error('Billing, fallback or data guard is unverified');
  validateWindow(x.verifiedAt, x.expiresAt, now);
  requireEvidence(x.billingEvidence,'billing guard'); requireEvidence(x.termsEvidence,'data permission/terms');
  if(!Array.isArray(x.routes)||x.routes.length!==2) throw new Error('Both exact independent routes require evidence');
  for(const id of ROUTES) {
    const m=x.routes.find(r=>r?.id===id);
    if(!m) throw new Error('Missing observed identity/tool/qualification evidence for '+id);
    validateRouteEvidence(m, 'groq');
  }
  return {schema:x.schema,provider:x.provider,adapter:x.adapter,verifiedAt:x.verifiedAt,expiresAt:x.expiresAt,routeIds:ROUTES,receiptSha256:createHash('sha256').update(raw).digest('hex')};
}
export function checkMultiProviderEligibility(raw, now=Date.now()) {
  if(typeof raw!=='string'||!raw.trim()) throw new Error('No current multi-provider eligibility receipt; inference blocked');
  let x; try { x=JSON.parse(raw); } catch { throw new Error('Malformed multi-provider eligibility receipt'); }
  if(!x||typeof x!=='object'||Array.isArray(x)||x.schema!=='ai-org-multi-provider-eligibility/v1') throw new Error('Wrong multi-provider receipt schema');
  if(x.paidFallback!==false||!Array.isArray(x.providers)||x.providers.length===0) throw new Error('Multi-provider eligibility requires at least one zero-charge provider with paidFallback=false');
  const eligibleProviders={groq:false,nvidia:false,opencode:false,openrouter:false,kilo:false};
  const eligibleModels=[];
  const seenProviders=new Set();
  const seenModels=new Set();
  for(const p of x.providers) {
    if(!p||typeof p!=='object'||!FREE_PROVIDERS.has(p.provider)||seenProviders.has(p.provider)) throw new Error('Duplicate or unapproved provider in eligibility receipt');
    seenProviders.add(p.provider);
    if(p.billingGuard!=='provider-enforced-no-charge'||p.paidFallback!==false||p.dataClass!=='public-source-and-synthetic-only'||p.privateOrCustomerData!==false||p.adapter!==ADAPTER_PINS[p.provider]||!Object.hasOwn(ADAPTER_PINS,p.provider)) throw new Error('Provider '+p.provider+' failed billing, fallback or data guard');
    validateWindow(p.verifiedAt, p.expiresAt, now);
    requireEvidence(p.billingEvidence, p.provider+' billing guard');
    requireEvidence(p.termsEvidence, p.provider+' data permission/terms');
    if(!Array.isArray(p.routes)||p.routes.length===0) throw new Error('Provider '+p.provider+' requires at least one qualified route');
    for(const r of p.routes) {
      validateRouteEvidence(r, p.provider);
      if(!EXACT_MODELS.has(r.id)||seenModels.has(r.id)) throw new Error('Unknown or duplicate exact model route: '+r.id);
      seenModels.add(r.id);
      eligibleModels.push(r.id);
    }
    eligibleProviders[p.provider]=true;
  }
  return {schema:x.schema,eligibleProviders,eligibleModels,receiptSha256:createHash('sha256').update(raw).digest('hex')};
}
// FCC worker currently supports Groq only. A qualified catalogue entry does not
// by itself enable another provider's controller, credentials or adapter.
export function checkWorkerEligibility(raw, now=Date.now()) {
  const schema=JSON.parse(raw || 'null')?.schema;
  if(schema!=='ai-org-multi-provider-eligibility/v1') return checkEligibility(raw,now);
  const receipt=checkMultiProviderEligibility(raw,now);
  const routeIds=receipt.eligibleModels.filter(id=>id.startsWith('groq/'));
  if(!routeIds.length) throw Error('No eligible Groq route for the current worker');
  return {...receipt,provider:'groq',routeIds};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    const validate=process.env.AI_ORG_ELIGIBILITY_MODE==='worker'?checkWorkerEligibility:checkEligibility;
    const result=validate(process.env.AI_ORG_PROVIDER_ELIGIBILITY ?? process.env.COURSE_PILOT_PROVIDER_ELIGIBILITY);
    if(process.argv[2]) writeFileSync(process.argv[2],JSON.stringify(result,null,2)+'\n',{mode:0o600});
    console.log('Current owner-supplied eligibility receipt validated; separate observed run receipts still required.');
  } catch(e) { console.error('::error::'+e.message); process.exitCode=1; }
}
