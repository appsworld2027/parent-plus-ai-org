import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// A smoke admission is an owner attestation, NOT a qualified runtime receipt.
// Keep this separate from AI_ORG_PROVIDER_ELIGIBILITY: the probes produce
// diagnostics and cannot bootstrap their own no-charge authorization.
export const SMOKE_MODELS = Object.freeze({
  'groq-native': Object.freeze(['groq/openai/gpt-oss-120b','groq/qwen/qwen3.8-27b']),
  'groq-adapter': Object.freeze(['groq/openai/gpt-oss-120b','groq/qwen/qwen3.8-27b']),
  'nvidia-adapter': Object.freeze(['nvidia_nim/nvidia/nemotron-3-ultra-550b-a55b','nvidia_nim/mistralai/mistral-large-4-1t-a52b','nvidia_nim/moonshotai/kimi-k3.1-pro']),
});
const providerFor = mode => mode.startsWith('groq-') ? 'groq' : 'nvidia';
function evidence(value, provider) {
  if (typeof value !== 'string' || value.length > 500) return false;
  if (/^https:\/\/github\.com\/appsworld2027\/parent-plus-ai-org\/issues\/\d+#issuecomment-\d+$/.test(value)) return true;
  try {
    const url = new URL(value);
    const hosts = provider === 'groq' ? ['groq.com','www.groq.com','console.groq.com'] : ['nvidia.com','www.nvidia.com','build.nvidia.com'];
    return url.protocol === 'https:' && hosts.includes(url.hostname) && !url.username && !url.password &&
      !url.port && !url.search && !url.hash && url.pathname.length > 1;
  } catch { return false; }
}
export function checkSmokeAdmission(raw, mode, sourceSha, now = Date.now()) {
  const models = SMOKE_MODELS[mode];
  if (!Array.isArray(models)) throw Error('Unknown smoke mode');
  let x;
  try { x = JSON.parse(raw); } catch { throw Error('Missing or malformed owner smoke admission'); }
  if (!x || x.schema !== 'ai-org-smoke-admission/v1' || x.provider !== providerFor(mode) ||
      x.billingGuard !== 'provider-enforced-no-charge' || x.paidFallback !== false ||
      (x.provider === 'groq' && (x.accountTier !== 'Free' || x.freeTierConfirmed !== true || x.paidUpgrade !== false || x.autoRecharge !== false)) ||
      x.dataClass !== 'synthetic-only' || x.privateOrCustomerData !== false ||
      x.adapter !== 'free-claude-code@6.19.56' || x.client !== 'claude-code@2.1.332' ||
      !/^[a-f0-9]{40}$/.test(sourceSha) || x.sourceSha !== sourceSha) throw Error('Smoke admission scope or exact revision is unverified');
  if (!Array.isArray(x.allowedModes) || !x.allowedModes.includes(mode) ||
      new Set(x.allowedModes).size !== x.allowedModes.length ||
      x.allowedModes.some(m => !Object.hasOwn(SMOKE_MODELS,m) || providerFor(m) !== x.provider)) throw Error('Smoke mode not explicitly authorized');
  if (!Array.isArray(x.models) || new Set(x.models).size !== models.length || x.models.length !== models.length ||
      models.some(m => !x.models.includes(m))) throw Error('Exact smoke model identities are not authorized');
  const verified = Date.parse(x.verifiedAt), expires = Date.parse(x.expiresAt);
  if (!Number.isFinite(verified) || !Number.isFinite(expires) || verified > now || now >= expires ||
      expires - verified > 7*86400000 || expires <= verified) throw Error('Smoke admission is expired or has an invalid time window');
  if (!evidence(x.billingEvidence,x.provider) || !evidence(x.termsEvidence,x.provider)) throw Error('Billing or data permission evidence missing');
  return {models:[...models], provider:x.provider};
}

export function nativeToolVerified(status, parsed, model) {
  if (status !== 200 || parsed?.model !== model || parsed?.choices?.length !== 1) return false;
  const choice = parsed.choices[0], calls = choice?.message?.tool_calls;
  if (choice?.finish_reason !== 'tool_calls' || !Array.isArray(calls) || calls.length !== 1) return false;
  const call = calls[0];
  if (call?.type !== 'function' || call.function?.name !== 'report_ready' || typeof call.function.arguments !== 'string') return false;
  try {
    const args = JSON.parse(call.function.arguments);
    return !!args && !Array.isArray(args) && Object.keys(args).length === 2 && args.ready === true && args.note === 'SYNTHETIC_OK';
  } catch { return false; }
}

export function adapterDiagnostic(log, proof, exitCode) {
  const expected = 'FCC TOOL OK';
  if (exitCode !== 0 || ![expected,expected+'\n'].includes(proof)) return false;
  try {
    const events = log.split(/\r?\n/).filter(line=>line.trim()).map(line=>JSON.parse(line));
    const results = events.filter(e=>e.type==='result');
    if (results.length !== 1 || results[0].subtype !== 'success' || results[0].is_error !== false) return false;
    const assistantContent = events.filter(e=>e.type==='assistant').flatMap(e=>Array.isArray(e.message?.content)?e.message.content:[]);
    const userContent = events.filter(e=>e.type==='user').flatMap(e=>Array.isArray(e.message?.content)?e.message.content:[]);
    const calls = assistantContent.filter(p=>p.type==='tool_use' && p.name==='Bash' && p.input?.command==='cat proof.txt' && typeof p.id==='string');
    return calls.some(c=>userContent.some(p=>p.type==='tool_result' && p.tool_use_id===c.id &&
      p.is_error!==true && (typeof p.content==='string' ? p.content.trim()===expected :
      Array.isArray(p.content) && p.content.length===1 && p.content[0].type==='text' && p.content[0].text.trim()===expected)));
  } catch { return false; }
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv[2]==='admit') {
      if (process.env.GITHUB_REPOSITORY !== 'appsworld2027/parent-plus-ai-org' ||
          process.env.GITHUB_EVENT_NAME !== 'workflow_dispatch' ||
          process.env.GITHUB_REF !== 'refs/heads/main' ||
          process.env.GITHUB_ACTOR !== process.env.GITHUB_REPOSITORY_OWNER ||
          process.env.GITHUB_TRIGGERING_ACTOR !== process.env.GITHUB_REPOSITORY_OWNER) throw Error('Owner-only main-branch manual smoke required');
      const result=checkSmokeAdmission(process.env.AI_ORG_SMOKE_ADMISSION,process.env.SMOKE_MODE,process.env.GITHUB_SHA);
      appendFileSync(process.env.GITHUB_OUTPUT,'models='+JSON.stringify(result.models)+'\n');
      console.log('Exact owner smoke admission validated; this is not proof of provider billing or qualified delivery.');
    } else if (process.argv[2]==='adapter') {
      const [, , , logPath, proofPath, rc, reportPath] = process.argv;
      const log=readFileSync(logPath,'utf8');
      let proof=''; try { proof=readFileSync(proofPath,'utf8'); } catch {}
      const passed=adapterDiagnostic(log,proof,Number(rc));
      const report={schema:'fcc-adapter-diagnostic/v2',run:process.env.RUN_URL,sourceSha:process.env.GITHUB_SHA,
        requestedModel:process.env.MODEL,adapter:'free-claude-code@6.19.56',client:'claude-code@2.1.332',
        diagnosticArtifactVerified:passed,adapterObservedIdentity:null,adapterQualificationPassed:false,
        billingStatus:'not-independently-verified',receiptSha256:createHash('sha256').update(log).digest('hex')};
      writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n',{mode:0o600});
      console.log('Adapter diagnostic '+(passed?'PASS':'FAIL')+'; upstream identity and billing still require independent evidence.');
      if (!passed) process.exitCode=1;
    } else throw Error('Unknown smoke command');
  } catch(e) { console.error('::error::'+e.message); process.exitCode=1; }
}
