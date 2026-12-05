import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { prepareWorkerProvider, prepareWorkerProviderFromFiles } from "../scripts/prepare-worker-provider.mjs";

const route=(overrides={})=>({
  id:"future-provider/vendor/reasoning-model-v9",provider:"future-provider",modelId:"vendor/reasoning-model-v9",
  modelFamily:"reasoning-v9",baseUrl:"https://api.future-provider.example/v1",apiFormat:"openai_chat",
  adapter:"free-claude-code@6.19.56",adapterArtifactSha256:"aa8f616be3fa899eb2bb3fb7413921194c07cdf0f5601145381b3b3afe3b791f",
  billingGuard:"provider-enforced-no-charge",paidFallback:false,zeroChargeVerified:true,termsVerified:true,
  observedIdentity:"vendor/reasoning-model-v9",toolCallingQualified:true,adapterQualified:true,
  adapterObservedIdentity:"vendor/reasoning-model-v9",apiKeyRequired:true,...overrides
});

test("private FCC configuration is generated for any qualified provider without returning credentials in metadata",()=>{
  const secret="provider-secret-do-not-log";
  const result=prepareWorkerProvider({route:route(),credentials:{"future-provider":secret}});
  assert.ok(result.contents.includes("FCC_CUSTOM_PROVIDERS="));
  assert.ok(result.contents.includes(secret));
  assert.ok(result.contents.includes("vendor/reasoning-model-v9"));
  assert.equal(result.metadata.provider,"future-provider");
  assert.equal(JSON.stringify(result.metadata).includes(secret),false);
  assert.match(result.metadata.fccModel,/^custom_[a-f0-9]{32}\/vendor\/reasoning-model-v9$/);
});

test("no-auth provider route does not receive a credential",()=>{
  const result=prepareWorkerProvider({route:route({apiKeyRequired:false}),credentials:{}});
  assert.ok(result.contents.includes('"api_keys":[]'));
  assert.equal(result.metadata.provider,"future-provider");
});

test("paid or missing-credential routes fail before FCC config is written",()=>{
  assert.throws(()=>prepareWorkerProvider({route:route(),credentials:{}}),/No credential/);
  assert.throws(()=>prepareWorkerProvider({route:route({paidFallback:true}),credentials:{"future-provider":"secret"} }),/paid fallback/);
});

test("file preparation resolves exact receipt route and writes a mode-0600 config",t=>{
  const dir=mkdtempSync(join(tmpdir(),"ai-org-provider-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const receipt=join(dir,"eligibility.json"),output=join(dir,".env");
  writeFileSync(receipt,JSON.stringify({eligibleRoutes:[route()]}));
  const meta=prepareWorkerProviderFromFiles(route().id,receipt,output,{AI_ORG_PROVIDER_CREDENTIALS:JSON.stringify({"future-provider":"secret"})});
  assert.equal(meta.id,route().id);
  assert.equal(statSync(output).mode & 0o777,0o600);
  assert.ok(readFileSync(output,"utf8").includes("secret"));
  assert.throws(()=>prepareWorkerProviderFromFiles("other/model",receipt,output,{AI_ORG_PROVIDER_CREDENTIALS:"{}"}),/absent/);
});

test("pre-launch development resolves a configured public provider without requiring an eligibility receipt",t=>{
  const dir=mkdtempSync(join(tmpdir(),"ai-org-dev-route-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const receipt=join(dir,"eligibility.json"),output=join(dir,".env");
  writeFileSync(receipt,JSON.stringify({eligibleRoutes:[]}));
  const meta=prepareWorkerProviderFromFiles("groq/openai/gpt-oss-120b",receipt,output,{
    AI_ORG_ALLOW_UNVERIFIED_ROUTE:"true",TOOL_MODE:"standard",AI_ORG_PROVIDER_CREDENTIALS:JSON.stringify({groq:"synthetic-test-key"})
  });
  assert.equal(meta.provider,"groq");
  assert.equal(meta.zeroChargeVerified,false);
  assert.equal(statSync(output).mode & 0o777,0o600);
  assert.ok(readFileSync(output,"utf8").includes("synthetic-test-key"));
});
