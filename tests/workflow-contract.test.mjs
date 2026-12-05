import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseDocument } from "yaml";
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("cross-repository private handbook consumers require the read-only deploy key", () => {
  for (const path of ["../.github/workflows/agent-worker.yml","../.github/workflows/ai-loop.yml","../.github/workflows/contract-lock.yml","../.github/workflows/handbook-connectivity.yml"]) {
    const workflow = read(path);
    assert.ok(workflow.includes("AI_ORG_HANDBOOK_SSH_KEY:") && workflow.includes("required: false"));
    assert.ok(workflow.includes("Detect AI Org handbook visibility"));
    assert.ok(workflow.includes("GITHUB_TOKEN: ${{ github.token }}"));
    assert.ok(workflow.includes("Authorization: Bearer $GITHUB_TOKEN"));
    assert.ok(workflow.includes("steps.handbook_visibility.outputs.private == 'true'"));
    assert.ok(workflow.includes("HANDBOOK_ACCESS: ${{ secrets.AI_ORG_HANDBOOK_SSH_KEY != '' }}"));
    assert.ok(workflow.includes("ssh-key: ${{ github.repository != 'appsworld2027/parent-plus-ai-org' && steps.handbook_visibility.outputs.private == 'true' && secrets.AI_ORG_HANDBOOK_SSH_KEY || '' }}"));
    assert.ok(workflow.includes("persist-credentials: false"));
    assert.ok(!workflow.includes("AI_ORG_HANDBOOK_TOKEN"));
  }
});

test("source visibility never substitutes for controller admission", () => {
  const worker = read("../.github/workflows/agent-worker.yml");
  assert.doesNotMatch(worker.slice(0, worker.indexOf("    runs-on:")), /UNATTENDED_AGENTS|github\.event\.repository\.private/);
  assert.match(worker, /held pending trusted controller admission/);
});

test("agent onboarding pack stays inside the workspace and is ignored by Git", () => {
  const worker = read("../.github/workflows/agent-worker.yml");
  assert.ok(worker.includes('ONBOARDING_DIR="$GITHUB_WORKSPACE/.ai-org-runtime"'));
  assert.ok(worker.includes('ONBOARDING_FILE="$ONBOARDING_DIR/onboarding.md"'));
  assert.ok(worker.includes("git rev-parse --git-path info/exclude"));
  assert.ok(worker.includes("grep -qxF '.ai-org-runtime/'"));
  assert.ok(worker.includes('cd "$GITHUB_WORKSPACE"'));
  assert.ok(worker.includes("test -s .ai-org-runtime/onboarding.md"));
  assert.ok(worker.includes('--out "$ONBOARDING_FILE"'));
  assert.ok(!worker.includes("--out /tmp/onboarding.md"));
  const router = read("../scripts/agent-router.mjs");
  assert.ok(router.includes("compact onboarding pack is embedded below in this initial prompt"));
  assert.ok(router.includes("Do not attempt to access `/tmp/onboarding.md`"));
  assert.ok(!router.includes("FIRST read `/tmp/onboarding.md`"));
});

test("the canonical background worker can run a configured development provider while reporting eligibility separately", () => {
  const worker = read("../.github/workflows/agent-worker.yml");
  const eligibility = worker.indexOf("- name: Verify provider eligibility before any inference");
  const route = worker.indexOf("- name: Route");
  const run = worker.indexOf("- name: Run agent with the selected free provider");
  assert.ok(eligibility >= 0 && eligibility < route && route < run, "eligibility must precede routing and model execution");
  assert.ok(worker.includes("AI_ORG_PROVIDER_ELIGIBILITY: ${{ vars.AI_ORG_PROVIDER_ELIGIBILITY }}"));
  assert.ok(worker.includes("ENGINE_FREE: ${{ steps.execution_boundary.outputs.admitted == 'true' }}"));
  assert.ok(worker.includes("Provider eligibility: UNKNOWN. A configured development route may still be attempted; cost and billing are unknown."));
  assert.ok(worker.includes('AI_ORG_ALLOW_UNVERIFIED_ROUTE: "true"'));
  assert.ok(worker.includes("AI_ORG_PROVIDER_CREDENTIALS: ${{ secrets.AI_ORG_PROVIDER_CREDENTIALS }}"));
  assert.ok(!worker.includes("NVIDIA_NIM_API_KEY"));
  assert.ok(!worker.includes("integrate.api.nvidia.com"));
  assert.ok(!worker.includes("nvidia_nim/"));
  assert.ok(worker.includes("Provider eligibility is unverified; the configured development route may be attempted and cost is unknown."));
  assert.ok(worker.includes('TITLE=$(jq -r \'.title // ""\' /tmp/item.json)'));
  assert.ok(worker.includes('[ "$GITHUB_REPOSITORY" = "appsworld2027/parent-plus-ai-org" ] && [ "$TITLE" = "[BUILD SMOKE] Q-001 failure diagnostics" ]'));
  assert.ok(worker.includes("The exact build smoke requires a current validated no-charge provider and adapter receipt; inference is blocked."));
  assert.ok(worker.includes("[ -z \"$STAGE_OVERRIDE\" ] && [ -z \"$QUALIFICATION_ROUTE\" ]"));
  assert.ok(worker.includes("prepare-worker-provider.mjs"));
  assert.ok(worker.includes("Actual FCC provider tool-call preflight: PASS"));
  assert.ok(worker.includes("free_claude_code-6.19.56-*.whl"));
  assert.ok(worker.includes("aa8f616be3fa899eb2bb3fb7413921194c07cdf0f5601145381b3b3afe3b791f"));
  const credentialUnset = worker.indexOf("unset AI_ORG_PROVIDER_CREDENTIALS GROQ_API_KEY API_KEY");
  const fccStart = worker.indexOf("nohup fcc-server");
  assert.ok(credentialUnset >= 0 && fccStart > credentialUnset, "FCC server must not inherit the full provider credential map");
  assert.ok(worker.includes('rm -f "$CREDENTIALS_FILE"'));
  assert.ok(worker.includes('nohup fcc-server >/dev/null 2>&1 &'));
  assert.ok(worker.includes('exec claude "$@"\' _ --bare -p'));
  assert.ok(worker.includes("SYSTEM_PROMPT=.ai-org-handbook/governance/FREE_AGENT_SYSTEM_PROMPT.md"));
  assert.ok(worker.includes('"$SYSTEM_PROMPT" /home/ai-org-readonly/system.md'));
  assert.ok(worker.includes("--system-prompt-file /home/ai-org-readonly/system.md"));
  assert.ok(worker.includes("TOOL_MODE: ${{ inputs.tool_mode }}"));
  assert.ok(worker.includes("STAGE_OVERRIDE: ${{ inputs.stage_override }}"));
  assert.ok(worker.includes("--tool-mode \"$TOOL_MODE\""));
  assert.ok(worker.includes("Synthetic stage override is restricted to read-only AI Org smoke-test issues."));
  assert.ok(worker.includes('TOOLS="Bash,Read"'));
  assert.ok(worker.includes('--tools "" --allowedTools ""'));
  assert.ok(worker.includes('Tool-enabled client is not admitted until controller isolation is proven.'));
  assert.ok(!worker.includes('--allowedTools "$TOOLS"'), "read-only mode must not pre-authorize unrestricted Bash");
  assert.equal((worker.match(/- name: Run agent with the selected free provider/g) || []).length, 1);
  const strategy = JSON.parse(read("../governance/EXECUTION_STRATEGIES.json")).profiles["free-packeted"];
  const caps = [strategy.worker.outputTokenCap, strategy.worker.embeddedReviewOutputTokenCap];
  assert.deepEqual(caps, [6000, 6000]);
  assert.ok(worker.includes('OUTPUT_TOKEN_CAP=512'));
  assert.ok(worker.includes('OUTPUT_TOKEN_CAP=768'));
  assert.ok(worker.includes('CLAUDE_CODE_MAX_OUTPUT_TOKENS="$OUTPUT_TOKEN_CAP"'));
  assert.ok(worker.includes('--max-turns "$STRATEGY_MAX_TURNS"'));
  assert.ok(worker.includes('timeout "$STRATEGY_WALL_SECONDS" sudo -u ai-org-readonly env -i'));
  assert.ok(worker.includes("Missing or invalid trusted strategy ceilings"));
  assert.ok(worker.includes("unset AI_ORG_PROVIDER_CREDENTIALS GROQ_API_KEY API_KEY"));
  const systemPrompt = read("../governance/FREE_AGENT_SYSTEM_PROMPT.md");
  assert.ok(systemPrompt.includes("There is no provider allowlist or model allowlist"));
  assert.ok(systemPrompt.includes("Never call a paid model"));
  assert.ok(systemPrompt.includes("The workflow owns publication"));
  assert.ok(systemPrompt.includes("do not invoke a write tool"));
  assert.ok(worker.includes("Publish and verify read-only completion report"));
  assert.ok(worker.includes("The workflow publishes it as the issue comment"));
  assert.ok(worker.includes("## Compact onboarding pack"));
  assert.ok(worker.includes("cat .ai-org-runtime/onboarding.md"));
  assert.ok(worker.includes("started-at"));
  assert.ok(worker.includes("github-actions[bot]"));
  assert.ok(worker.includes("Workflow could not verify its read-only report comment."));
});

test("the exact build-smoke eligibility command validates the checked-out receipt and fails closed when stale", () => {
  const doc = parseDocument(read("../.github/workflows/agent-worker.yml")).toJS();
  const command = doc.jobs.agent.steps.find(x => x.id === "provider_eligibility").run;
  const temp = mkdtempSync(join(tmpdir(), "ai-org-build-smoke-eligibility-"));
  try {
    const bin = join(temp, "bin");
    const registry = join(temp, "registry.json");
    const gitShim = join(bin, "git");
    const nodeShim = join(bin, "node");
    mkdirSync(bin);
    writeFileSync(registry, read("../governance/PILOT_PROVIDER_REGISTRY.json"));
    writeFileSync(gitShim, `#!/bin/sh\nif [ "\${1-}" = "-C" ] && [ "\${2-}" = ".ai-org-handbook" ] && [ "\${3-}" = "show" ] && [ "\${4-}" = "HEAD:governance/PILOT_PROVIDER_REGISTRY.json" ]; then cat "$Q001_TEST_REGISTRY"; else exec "$REAL_GIT" "$@"; fi\n`);
    writeFileSync(nodeShim, `#!/bin/sh\nif [ "\${1-}" = ".ai-org-handbook/scripts/course-pilot/eligibility.mjs" ]; then exec "$REAL_NODE" "$Q001_TEST_REPO/scripts/course-pilot/eligibility.mjs" "\${2-}"; fi\nexec "$REAL_NODE" "$@"\n`);
    chmodSync(gitShim, 0o755);
    chmodSync(nodeShim, 0o755);

    const run = (itemTitle) => {
      const output = join(temp, "output");
      const summary = join(temp, "summary");
      writeFileSync(output, "");
      writeFileSync(summary, "");
      writeFileSync(join(temp, "item.json"), JSON.stringify({ title: itemTitle }));
      const env = {
        ...process.env, PATH: `${bin}:${process.env.PATH}`, REAL_GIT: execFileSync("which", ["git"], { encoding: "utf8" }).trim(),
        REAL_NODE: process.execPath, Q001_TEST_REGISTRY: registry,
        Q001_TEST_REPO: new URL("../", import.meta.url).pathname,
        GITHUB_REPOSITORY: "appsworld2027/parent-plus-ai-org", TOOL_MODE: "standard",
        STAGE_OVERRIDE: "", QUALIFICATION_ROUTE: "", QUALIFICATION_FIXTURE: "",
        AI_ORG_PROVIDER_ELIGIBILITY: "", AI_ORG_QUALIFICATION_PROVIDER_ELIGIBILITY: "",
        AI_ORG_ELIGIBILITY_MODE: "worker", GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: summary,
      };
      const wrapped = command.replace("/tmp/item.json", join(temp, "item.json"));
      const result = spawnSync("bash", ["-e", "-c", wrapped], { cwd: new URL("../", import.meta.url), env, encoding: "utf8" });
      return { result, output: readFileSync(output, "utf8"), summary: readFileSync(summary, "utf8") };
    };

    const valid = run("[BUILD SMOKE] Q-001 failure diagnostics");
    assert.equal(valid.result.status, 0, valid.result.stderr);
    assert.match(valid.output, /eligible=true/);
    assert.match(valid.summary, /canonical current registry validated/);

    const stale = JSON.parse(readFileSync(registry, "utf8"));
    for (const provider of stale.providers) provider.expiresAt = "2020-01-01T00:00:00Z";
    writeFileSync(registry, JSON.stringify(stale));
    const expired = run("[BUILD SMOKE] Q-001 failure diagnostics");
    assert.notEqual(expired.result.status, 0);
    assert.match(expired.result.stdout, /requires a current validated no-charge provider and adapter receipt/);
    assert.match(expired.output, /eligible=false/);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

test("the synthetic free-model smoke is manual and read-only; public access is limited to AI Org itself", () => {
  const smoke = read("../.github/workflows/free-agent-smoke.yml");
  assert.ok(!smoke.includes("pull_request:"));
  assert.ok(smoke.includes("workflow_dispatch:"));
  assert.ok(smoke.includes("vars.UNATTENDED_AGENTS == 'on'"));
  assert.ok(smoke.includes("github.repository == 'appsworld2027/parent-plus-ai-org'"));
  assert.ok(!smoke.includes("github.event.repository.private == true"));
  assert.ok(smoke.includes("github.ref == 'refs/heads/main'"));
  assert.ok(smoke.includes("tool_mode: readonly"));
  assert.equal(parseDocument(smoke).toJS().on.workflow_dispatch.inputs.stage.default, "ai:discovery");
});

test("resume and caller workflows allow public source repositories without the former execution switch", () => {
  const resume = read("../.github/workflows/agent-resume.yml");
  assert.match(resume, /if: true/);
  assert.doesNotMatch(resume, /github\.event\.repository\.private|UNATTENDED_AGENTS/);
  for (const label of ["ai:discovery", "ai:plan", "ai:lane-a", "ai:lane-b", "ai:design", "ai:tests", "ai:tests-review", "ai:tests-signoff", "ai:build", "ai:database", "ai:integration", "ai:qa", "ai:review", "ai:release-ops", "ai:fix"]) {
    assert.ok(resume.includes(JSON.stringify(label)), "resume includes " + label);
  }
  const caller = read("../.github/workflows/ai-agents.yml");
  assert.doesNotMatch(caller, /github\.event\.repository\.private|UNATTENDED_AGENTS/);
  assert.ok(caller.includes("tool_mode: ${{ github.event_name == 'issues' && startsWith(github.event.issue.title || '', '[SMOKE TEST]') && 'readonly' || 'standard' }}"));
  assert.ok(caller.includes("stage_override: ${{ github.event_name == 'issues' && startsWith(github.event.issue.title || '', '[SMOKE TEST]') && 'ai:discovery' || '' }}"));
  const loop = read("../.github/workflows/ai-loop.yml");
  assert.match(loop, /if: true/);
  assert.doesNotMatch(loop, /github\.event\.repository\.private/);
});

test("read-only completion verification compares parsed timestamps, not ISO strings", () => {
  const worker = read("../.github/workflows/agent-worker.yml");
  assert.ok(worker.includes('STARTED_EPOCH=$(date -d "$STARTED_AT" +%s)'));
  assert.ok(worker.includes("fromdateiso8601"));
  assert.ok(worker.includes("(.created_at | epoch) >= $started"));
  assert.ok(!worker.includes("(.created_at >= $started)"));
});

test("the canonical organization workflow forwards the signed-receipt key to its reusable worker", () => {
  const workflow = parseDocument(read("../.github/workflows/ai-agents.yml")).toJS();
  const worker = parseDocument(read("../.github/workflows/agent-worker.yml")).toJS();
  assert.equal(worker.on.workflow_call.secrets.AI_ORG_RECEIPT_HMAC_KEY.required, false);
  assert.equal(workflow.jobs.agent.secrets.AI_ORG_RECEIPT_HMAC_KEY, "${{ secrets.AI_ORG_RECEIPT_HMAC_KEY }}");
  assert.ok(workflow.jobs.agent.secrets.GROQ_API_KEY);
  const workflowText = JSON.stringify(workflow);
  assert.ok(!workflowText.includes("NVIDIA_NIM_API_KEY"));
  assert.ok(!workflowText.includes("ANTHROPIC_API_KEY"));
  assert.ok(!workflowText.includes("OPENAI_API_KEY"));
});

test("all GitHub workflow YAML parses without errors", () => {
  const dir = new URL("../.github/workflows/", import.meta.url);
  for (const file of readdirSync(dir).filter(f => /[.]ya?ml$/.test(f))) {
    const document = parseDocument(readFileSync(new URL(file,dir),"utf8"));
    assert.deepEqual(document.errors.map(e => e.message), [], file);
    assert.ok(document.get("jobs"), file);
    assert.ok(document.get("on"), file);
  }
});

test("read-only completion uses the declared issue input instead of a nonexistent item output", () => {
  const workflow = parseDocument(read("../.github/workflows/agent-worker.yml")).toJS();
  const step = workflow.jobs.agent.steps.find(s => s.name === "Publish and verify read-only completion report");
  assert.equal(step.env.NUMBER, "${{ inputs.number }}");
});

test("read-only completion normalizes the role prefix and verifies the exact run receipt", () => {
  const worker = read("../.github/workflows/agent-worker.yml");
  assert.ok(worker.includes('RECEIPT="Run: $RUN_URL (attempt $GITHUB_RUN_ATTEMPT)"'));
  assert.ok(worker.includes('startswith($marker) and contains($receipt)'));
  assert.ok(worker.includes('REPORT=$(printf'));
  assert.ok(worker.includes('"$MARKER" "$REPORT" "$RECEIPT"'));
  assert.ok(worker.includes('issues/comments/$COMMENT_ID'));
  assert.ok(worker.includes('for attempt in 1 2 3 4 5'));
});

test("free smoke can exercise only synthetic discovery and reviewer seats", () => {
  const workflow = parseDocument(read("../.github/workflows/free-agent-smoke.yml")).toJS();
  assert.deepEqual(workflow.on.workflow_dispatch.inputs.stage.options, ["ai:discovery", "ai:review"]);
  assert.equal(workflow.jobs.smoke.with.tool_mode, "readonly");
  assert.equal(workflow.jobs.smoke.with.stage_override, "${{ inputs.stage }}");
  const worker = read("../.github/workflows/agent-worker.yml");
  assert.ok(worker.includes('Reviewer smoke requires a dedicated Reviewer smoke issue.'));
});

test("read-only work receives bounded authoritative issue body and reviewer fixture is checked", () => {
  const worker = read("../.github/workflows/agent-worker.yml");
  assert.ok(worker.includes("Authoritative current task: issue #%s"));
  assert.ok(worker.includes("cat /tmp/body.md"));
  assert.ok(worker.includes("Read-only issue body exceeds bounded prompt size."));
  assert.ok(worker.includes("Synthetic reviewer did not reject the flawed rule."));
  assert.ok(worker.includes("registration email password duplicate"));
});

test("read-only reporting is workflow-owned across all prompt sources", () => {
  const worker = read("../.github/workflows/agent-worker.yml");
  const prompt = read("../governance/FREE_AGENT_SYSTEM_PROMPT.md");
  const router = read("../scripts/agent-router.mjs");
  assert.ok(worker.includes("Read-only mode: never write or post comments."));
  assert.ok(worker.includes("start with a separate Verdict: APPROVE or Verdict: REJECT line"));
  assert.ok(prompt.includes("Never attempt to publish a read-only report"));
  assert.ok(router.includes("The workflow owns stage transitions and publishes your final assistant report."));
  assert.ok(!router.includes("Only perform the specific issue comment explicitly requested"));
});

test("test-stage handover checks fail closed and clear only the routed stage", t => {
  const workflow = parseDocument(read("../.github/workflows/agent-worker.yml")).toJS();
  const step = Object.values(workflow.jobs).flatMap(job => job.steps)
    .find(candidate => candidate.name === "Handover check");
  assert.match(step.env.STAGE, /steps\.router\.outputs\.stage/);

  const root = mkdtempSync(join(tmpdir(), "worker-handover-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "agent-logs"));
  const stubs = `
git() {
  case "$1" in
    fetch) [ "$CASE" != fetch ];;
    rev-parse) printf '%040d\n' 2;;
    merge-base) [ "$CASE" != history ];;
    diff)
      if [ "$CASE" = wrong ]; then
        echo 'docs/product/demo/handoffs/02-ai:tests-quinn-qa.md'
      else
        echo 'docs/product/demo/handoffs/02-ai:tests-review-quinn-qa.md'
      fi;;
    show) echo packet;;
    *) return 99;;
  esac
}
node() { [ "$CASE" != invalid ]; }
gh() {
  printf '%s\n' "$*" >> "$EVENTS"
  [[ "$CASE" != label || "$*" != *--remove-label* ]]
}
touch() { :; }
`;
  for (const scenario of ["ok", "baseline", "fetch", "history", "wrong", "invalid", "label"]) {
    const events = join(root, scenario);
    const result = spawnSync("bash", ["-c", stubs + "\n" + step.run.replaceAll("/tmp/", root + "/")], {
      encoding: "utf8",
      env: {
        ...process.env, CASE: scenario, EVENTS: events, NUMBER: "7", GITHUB_REPOSITORY: "fixture/example",
        GITHUB_STEP_SUMMARY: join(root, "summary"), STAGE: "ai:tests-review", ROLE: "quinn-qa",
        slug: "demo", contract_before: scenario === "baseline" ? "" : "1".repeat(40), docs_folder: "docs/product",
      },
    });
    const calls = readFileSync(events, "utf8");
    assert.equal(result.status, scenario === "ok" ? 0 : 1, scenario + ": " + result.stderr);
    assert.equal(calls.includes("--remove-label ai:tests-review"), ["ok", "label"].includes(scenario), scenario);
    assert.equal(calls.includes("--add-label ai:blocked"), scenario !== "ok", scenario);
  }
});

test("dashboard workflow checks provider-neutral eligibility before claiming free model routing", () => {
  const raw = read("../.github/workflows/dashboard.yml");
  const workflow = parseDocument(raw).toJS();
  const steps = workflow.jobs.build.steps;
  const eligibilityIdx = steps.findIndex(s => s.id === "provider_eligibility");
  const buildIdx = steps.findIndex(s => s.name === "Build dashboard");
  assert.ok(eligibilityIdx >= 0 && eligibilityIdx < buildIdx);
  assert.equal(steps[eligibilityIdx].env.AI_ORG_PROVIDER_ELIGIBILITY, "${{ vars.AI_ORG_PROVIDER_ELIGIBILITY }}");
  assert.ok(steps[eligibilityIdx].run.includes("scripts/course-pilot/eligibility.mjs"));
  assert.equal(steps[buildIdx].env.ENGINE_FREE, "${{ steps.provider_eligibility.outputs.eligible == 'true' }}");
  assert.ok(!raw.includes("NVIDIA_NIM_API_KEY"));
  const dashboardScript = read("../scripts/build-dashboard.mjs");
  assert.ok(dashboardScript.includes("not verified / paused"));
});

test("no GitHub workflow defines Codex or paid OpenAI execution paths", () => {
  const dir = new URL("../.github/workflows/", import.meta.url);
  for (const file of readdirSync(dir).filter(f => /[.]ya?ml$/.test(f))) {
    const text = readFileSync(new URL(file, dir), "utf8");
    assert.doesNotMatch(text, /CODEX_AUTH|OPENAI_API_KEY|\bcodex\s+exec\b/i, file);
  }
});

import {checkSmokeAdmission, nativeToolVerified, adapterDiagnostic, SMOKE_MODELS} from "../scripts/provider-smoke-admission.mjs";
const smokeSha="a".repeat(40), smokeNow=Date.parse("2026-12-01T00:00:00Z");
const admission={schema:"ai-org-smoke-admission/v1",provider:"groq",sourceSha:smokeSha,
  billingGuard:"provider-enforced-no-charge",paidFallback:false,accountTier:"Free",freeTierConfirmed:true,paidUpgrade:false,autoRecharge:false,
  dataClass:"synthetic-only",privateOrCustomerData:false,
  adapter:"free-claude-code@6.19.56",client:"claude-code@2.1.332",allowedModes:["groq-native","groq-adapter"],
  models:[...SMOKE_MODELS["groq-native"]],verifiedAt:"2026-11-30T00:00:00Z",expiresAt:"2026-12-02T00:00:00Z",
  billingEvidence:"https://console.groq.com/settings/billing",termsEvidence:"https://groq.com/terms"};
test("FCC live native and adapter probes depend on owner-supplied no-charge admission, not key presence",()=>{
  const fcc=read("../.github/workflows/fcc-smoke.yml"), doc=parseDocument(fcc).toJS();
  assert.deepEqual(doc.on.workflow_dispatch.inputs.mode.options,["groq-native","groq-adapter","nvidia-adapter"]);
  assert.deepEqual(doc.permissions,{contents:"read"});
  for(const job of [doc.jobs["groq-native"],doc.jobs.adapter,doc.jobs["controlled-adapter"]]){
    assert.equal(job.needs,"admission");
    assert.match(job.if,/needs\.admission\.result == 'success'/);
    assert.ok(job.steps.some(s=>s.uses==="actions/checkout@v5"&&s.with?.["persist-credentials"]===false));
  }
  assert.doesNotMatch(JSON.stringify(doc.jobs.admission),/secrets\.|GROQ_API_KEY|NVIDIA_NIM_API_KEY/);
  assert.match(fcc,/AI_ORG_SMOKE_ADMISSION: /);
  assert.match(fcc,/secrets\.AI_ORG_GROQ_QUALIFICATION_KEY/);
  assert.match(doc.jobs["controlled-adapter"].if,/inputs\.mode == 'groq-adapter'/);
  assert.match(doc.jobs.adapter.if,/inputs\.mode == 'nvidia-adapter'/);
  assert.ok(doc.jobs["controlled-adapter"].steps.some(s=>s.run?.includes('controlled.py host "$IMAGE" offline')));
  assert.ok(doc.jobs["controlled-adapter"].steps.some(s=>s.run?.includes('controlled.py host "$CONTROLLED_FCC_IMAGE" actual')));
  assert.match(fcc,/free-claude-code==6\.19\.56/);
  assert.match(fcc,/@anthropic-ai\/claude-code@2\.1\.332/);
  assert.match(fcc,/sudo -u fcc-smoke-agent env -i/);
  assert.match(fcc,/unset GROQ_API_KEY NVIDIA_NIM_API_KEY/);
  const upload=doc.jobs.adapter.steps.find(s=>s.uses?.startsWith("actions/upload-artifact"));
  assert.equal(upload.with.path,"/tmp/fcc-diagnostic/report.json");
  assert.doesNotMatch(fcc,/tail -\d+ .*fcc\.log|tail -\d+ .*agent\.stderr/);
});
test("smoke admission rejects missing, expired, future, mismatched, paid or private evidence",()=>{
  const run=(x,mode="groq-native",sha=smokeSha)=>checkSmokeAdmission(JSON.stringify(x),mode,sha,smokeNow);
  assert.deepEqual(run(admission).models,SMOKE_MODELS["groq-native"]);
  assert.deepEqual(run(admission,"groq-adapter").models,SMOKE_MODELS["groq-adapter"]);
  assert.throws(()=>checkSmokeAdmission("","groq-native",smokeSha,smokeNow));
  for(const changes of [
    {billingGuard:"unverified"},{paidFallback:true},{accountTier:"Developer"},{freeTierConfirmed:false},{paidUpgrade:true},{autoRecharge:true},
    {privateOrCustomerData:true},{dataClass:"private"},
    {billingEvidence:"https://attacker.example/receipt"},{termsEvidence:""},{sourceSha:"b".repeat(40)},
    {allowedModes:["groq-native","nvidia-adapter"]},{allowedModes:[]},{models:["groq/unknown"]},
    {models:[admission.models[0],admission.models[0]]},{adapter:"free-claude-code@latest"},{client:"claude-code@latest"},
    {verifiedAt:"2026-12-02T00:00:00Z"},{expiresAt:"2026-12-01T00:00:00Z"},
    {expiresAt:"2026-12-30T00:00:00Z"}
  ]) assert.throws(()=>run({...admission,...changes}),JSON.stringify(changes));
  assert.throws(()=>run(admission,"nvidia-adapter"));
  assert.throws(()=>run(admission,"unsupported"));
  assert.throws(()=>run(admission,"groq-native","b".repeat(40)));
});
test("native diagnostic requires exact tool name, arguments, outcome and observed model",()=>{
  const model="openai/gpt-oss-120b";
  const response={model,choices:[{finish_reason:"tool_calls",message:{tool_calls:[{type:"function",function:{name:"report_ready",arguments:'{"ready":true,"note":"SYNTHETIC_OK"}'}}]}}]};
  assert.equal(nativeToolVerified(200,response,model),true);
  assert.equal(nativeToolVerified(400,response,model),false);
  for(const mutate of [
    x=>x.model="different",x=>x.choices[0].finish_reason="stop",x=>x.choices[0].message.tool_calls=[],
    x=>x.choices[0].message.tool_calls[0].function.name="other",
    x=>x.choices[0].message.tool_calls[0].function.arguments='{"ready":false,"note":"SYNTHETIC_OK"}',
    x=>x.choices[0].message.tool_calls[0].function.arguments='{"ready":true,"note":"SYNTHETIC_OK","extra":1}',
    x=>x.choices[0].message.tool_calls.push(x.choices[0].message.tool_calls[0])
  ]) {const x=structuredClone(response);mutate(x);assert.equal(nativeToolVerified(200,x,model),false);}
});
test("adapter diagnostic requires successful process, exact file and matching shell tool result; unknown is not qualification",()=>{
  const events=[{type:"assistant",message:{content:[{type:"tool_use",name:"Bash",id:"tool1",input:{command:"cat proof.txt"}}]}},
    {type:"user",message:{content:[{type:"tool_result",tool_use_id:"tool1",content:"FCC TOOL OK",is_error:false}]}},
    {type:"result",subtype:"success",is_error:false}];
  const log=x=>x.map(e=>JSON.stringify(e)).join("\n");
  assert.equal(adapterDiagnostic(log(events),"FCC TOOL OK\n",0),true);
  assert.equal(adapterDiagnostic(log(events),"prefix FCC TOOL OK",0),false);
  assert.equal(adapterDiagnostic(log(events),"FCC TOOL OK",1),false);
  assert.equal(adapterDiagnostic(log(events.slice(1)),"FCC TOOL OK",0),false);
  for(const mutate of [
    x=>x[0].message.content[0].input.command="echo FCC TOOL OK",
    x=>x[1].message.content[0].tool_use_id="other",
    x=>x[1].message.content[0].is_error=true,
    x=>x[2].is_error=true
  ]) {const x=structuredClone(events);mutate(x);assert.equal(adapterDiagnostic(log(x),"FCC TOOL OK",0),false);}
});

test("canonical worker installs pinned client before credential use, verifies exact probe identity, and isolates no-tool qualification",()=>{
  const workflow=read("../.github/workflows/agent-worker.yml"), doc=parseDocument(workflow).toJS();
  const steps=Object.values(doc.jobs).find(j=>j.steps?.some(s=>s.name?.startsWith("Run agent with the selected free provider"))).steps;
  const install=steps.find(s=>s.name==="Install pinned free adapter and client without provider credentials");
  const run=steps.find(s=>s.name?.startsWith("Run agent with the selected free provider"));
  assert.ok(steps.indexOf(install)<steps.indexOf(run));
  assert.deepEqual(install.env,{GH_TOKEN:"",GITHUB_TOKEN:"",GROQ_API_KEY:""});
  assert.match(install.run,/@anthropic-ai\/claude-code@2\.1\.332/);
  assert.match(install.run,/pip download --python-version 3\.14\.10 --no-deps --only-binary=:all:/);
  assert.match(install.run,/uv tool install --python 3\.14\.10 "\$wheel"/);
  assert.ok(install.run.indexOf("sha256sum -c -")<install.run.indexOf("uv tool install"));
  assert.doesNotMatch(run.run,/npm install -g|astral\.sh\/uv\/install/);
  assert.match(run.run,/\.model == \$model/);
  assert.match(run.run,/\.name=="report_ready"/);
  assert.match(run.run,/\.input==\{"ready":true\}/);
  assert.match(run.run,/sudo -u ai-org-readonly env -i/);
  assert.match(run.run,/--system-prompt-file \/home\/ai-org-readonly\/system\.md --tools "" --allowedTools ""/);
  assert.match(run.run,/trap 'rm -f "\$HOME\/\.fcc\/\.env"/);
  const log=steps.find(s=>s.name==="Save agent logs");
  assert.match(log.with.path,/worker-result\.json/);
  assert.doesNotMatch(log.with.path,/fcc\.log|agent\.jsonl|agent\.stderr|probe-response/);
});

test("standard worker cannot infer or expose controller credentials without an isolated execution boundary",()=>{
  const doc=parseDocument(read("../.github/workflows/agent-worker.yml")).toJS();
  const job=doc.jobs.agent, steps=job.steps;
  const boundary=steps.find(s=>s.id==="execution_boundary"), route=steps.find(s=>s.id==="router");
  const execution=steps.find(s=>s.name?.startsWith("Run agent with the selected free provider"));
  assert.ok(steps.indexOf(boundary)<steps.indexOf(route));
  assert.equal(job.if, "github.repository != 'appsworld2027/parent-plus-ai-org' || github.ref == 'refs/heads/main'");
  assert.equal(steps.find(s => s.name === "Load AI Org handbook").with.ref,
    "${{ github.repository == 'appsworld2027/parent-plus-ai-org' && github.sha || inputs.handbook_ref }}");
  assert.equal(Object.hasOwn(job.env,"GH_TOKEN"),false);
  assert.equal(steps[0].with["persist-credentials"],false);
  assert.match(boundary.run,/\[ "\$TOOL_MODE" = "readonly" \]/);
  assert.match(boundary.run,/admitted=false/);
  assert.match(route.env.ENGINE_FREE,/execution_boundary.outputs.admitted == 'true'/);
  assert.match(execution.if,/execution_boundary.outputs.admitted == 'true'/);
  assert.equal(execution.env.GH_TOKEN,"");
  assert.equal(execution.env.GITHUB_TOKEN,"");
  assert.doesNotMatch(execution.run,/--tools "\$TOOLS"|--allowedTools "\$ALLOWED_TOOLS"/);
  assert.match(read("../scripts/provider-adapter.mjs"),/ENABLE_WEB_SERVER_TOOLS: "false"/);
  const report=steps.find(s=>s.name==="Report a failed run");
  assert.doesNotMatch(report.run,/agent\.jsonl|tail -c|\/tmp\/agent-logs\/\*\.txt/);
  assert.match(report.run,/Raw model text and diagnostics withheld/);
});
test("Maya captures issue and contract history before credential-isolated execution", () => {
  const workflow = parseDocument(read("../.github/workflows/agent-worker.yml")).toJS();
  const steps = workflow.jobs.agent.steps;
  const baseline = steps.find(step => step.name === "Capture discovery baseline");
  const execution = steps.find(step => step.name?.startsWith("Run agent with the selected free provider"));
  assert.ok(steps.indexOf(baseline) < steps.indexOf(execution));
  assert.equal(baseline.env.GH_TOKEN, "${{ github.token }}");
  assert.equal(baseline.env.GIT_CONFIG_VALUE_0, "!gh auth git-credential");
  assert.match(baseline.run, /gh api --paginate/);
  assert.match(baseline.run, /verify-discovery-output\.mjs snapshot/);
  assert.doesNotMatch(execution.run, /discovery-comments-before|verify-discovery-output\.mjs snapshot/);
});

test("standard worker pause takes precedence over the CLI transcript classifier", () => {
  const workflow = parseDocument(read("../.github/workflows/agent-worker.yml")).toJS();
  const steps = workflow.jobs.agent.steps;
  const worker = steps.find(step => step.name?.startsWith("Run agent with the selected free provider"));
  const classifier = worker.run.slice(worker.run.indexOf('RESULT=""'), worker.run.indexOf('rc=$(jq -er'));
  assert.ok(classifier.includes('execution-receipt.json'));
  assert.ok(classifier.includes('.payload.runId == $run'));
  assert.ok(classifier.includes('.payload.sourceSha == $sha'));
  assert.ok(classifier.includes('.payload.attempt == $attempt'));
  assert.ok(classifier.includes('.payload.stage == $stage'));
  assert.ok(classifier.includes('.payload.status == $kind'));
  assert.ok(classifier.includes('$rc == 1 or $rc == 2'));
  assert.ok(classifier.includes('requireSignature: true'));
  assert.ok(classifier.indexOf('.payload.status == $kind') < classifier.indexOf('classify-worker-result.mjs'));
  assert.doesNotMatch(classifier, /\.kind = "execution-boundary"/);
  assert.equal(worker.env.AI_ORG_RECEIPT_HMAC_KEY, "${{ secrets.AI_ORG_RECEIPT_HMAC_KEY }}");
  assert.match(worker.run, /paused\)\s+pause_reason=/);
  assert.match(worker.run, /\.payload\.toolAudit\.writes/);
  const report = steps.find(step => step.name === "Report a failed run");
  assert.match(report.run, /MARKER="ai-org:paused"/);
  assert.match(report.run, /\.payload\.model.*\.observedModel/);
});

test("launch-critical changes get automatic exact-main quality verification",()=>{
  const d=parseDocument(read("../.github/workflows/quality.yml")).toJS();
  assert.ok(d.on.push.branches.includes("main"));
  assert.ok(d.on.push.paths.includes("governance/ROLE_QUALIFICATION_ADMISSION.json"));
  assert.ok(d.on.push.paths.includes(".github/workflows/agent-worker.yml"));
  assert.equal(d.jobs.quality.if,undefined);
  assert.equal(d.jobs.quality.steps[0].with.ref,"${{ github.event.pull_request.head.sha || github.sha }}");
});

test("execute the real worker boundary shell without provider calls; file presence never grants standard admission",()=>{
  const doc=parseDocument(read("../.github/workflows/agent-worker.yml")).toJS();
  const step=doc.jobs.agent.steps.find(s=>s.id==="execution_boundary");
  const root=mkdtempSync(join(tmpdir(),"worker-boundary-"));
  try{
    // Exact read-only qualification remains available.
    for(const [repo,mode,fixture,override,expected] of [
      ["appsworld2027/parent-plus-ai-org","standard","","","false"],
      ["appsworld2027/parent-plus-ai-org","standard","dev-v1","","false"],
      ["appsworld2027/parent-plus-ai-org","readonly","","","false"],
      ["appsworld2027/parent-plus-ai-org","readonly","","ai:build","false"],
      ["appsworld2027/parent-plus-ai-org","readonly","dev-v1","","true"],
      ["appsworld2027/parent-plus-ai-org","readonly","","ai:discovery","true"],
      ["appsworld2027/parent-plus-ai-org","readonly","","ai:review","true"],
      ["appsworld2027/other","readonly","dev-v1","","false"]
    ]){
      const out=join(root,Math.random().toString(36).slice(2));
      const result=spawnSync("bash",["-c",step.run],{cwd:root,encoding:"utf8",env:{PATH:process.env.PATH,GITHUB_REPOSITORY:repo,TOOL_MODE:mode,QUALIFICATION_FIXTURE:fixture,STAGE_OVERRIDE:override,GITHUB_OUTPUT:out}});
      assert.equal(result.status,0,result.stderr);
      assert.equal(readFileSync(out,"utf8").trim(),"admitted="+expected);
    }
    // Even with the runtime files present, both public and private standard work remain held.
    mkdirSync(join(root,".ai-org-handbook/scripts"),{recursive:true});
    writeFileSync(join(root,".ai-org-handbook/scripts/standard-worker.mjs"),"// isolated\n");
    writeFileSync(join(root,".ai-org-handbook/scripts/tool-broker.mjs"),"// broker\n");
    for(const [repo,mode,fixture,override,priv,expected] of [
      ["appsworld2027/parent-plus-ai-org","standard","","","false","false"],
      ["appsworld2027/parent-plus-ai-org","standard","dev-v1","","false","false"],
      ["appsworld2027/parent-plus-ai-org","standard","","ai:build","false","false"],
      ["appsworld2027/other","standard","","","false","false"],
      ["appsworld2027/private-product","standard","","","true","false"]
    ]){
      const out=join(root,Math.random().toString(36).slice(2));
      const result=spawnSync("bash",["-c",step.run],{cwd:root,encoding:"utf8",env:{PATH:process.env.PATH,GITHUB_REPOSITORY:repo,TOOL_MODE:mode,QUALIFICATION_FIXTURE:fixture,STAGE_OVERRIDE:override,PRIVATE_REPO:priv,GITHUB_OUTPUT:out}});
      assert.equal(result.status,0,result.stderr);
      assert.equal(readFileSync(out,"utf8").trim(),"admitted="+expected);
    }
  }finally{rmSync(root,{recursive:true,force:true});}
  const item=doc.jobs.agent.steps.find(s=>s.id==="item");
  assert.match(item.run,/A labelled issue is not evidence that its body is synthetic/);
  assert.match(item.run,/Synthetic reminder inventory:/);
  assert.match(item.run,/Synthetic review: registration/);
  const onboarding=doc.jobs.agent.steps.find(s=>s.name==="Onboarding pack");
  assert.match(onboarding.run,/if \[ "\$TOOL_MODE" = "readonly" \]; then SLUG=""; fi/);
});

test("unsafe historical manual inference routes fail at no-secret admission before any secret-bearing job",()=>{
  for(const path of ["model-trial.yml","nim-probe.yml","safe-trial.yml"]){
    const doc=parseDocument(read("../.github/workflows/"+path)).toJS();
    const hold=doc.jobs["legacy-admission"];
    assert.deepEqual(hold.permissions,{});
    assert.equal(hold.steps.length,1);
    assert.match(hold.steps[0].run,/exit 1/);
    assert.doesNotMatch(JSON.stringify(hold),/secrets\.|checkout|provider credential/i);
    const roots=Object.entries(doc.jobs).filter(([name,job])=>name!=="legacy-admission"&&!job.needs);
    assert.deepEqual(roots,[],path+" every legacy job requires a predecessor");
    // Prove all secret-bearing job graphs depend on the hard admission failure.
    function depends(name,visited=new Set()){
      if(name==="legacy-admission")return true;
      if(visited.has(name))return false;
      const deps=doc.jobs[name]?.needs;
      return (Array.isArray(deps)?deps:deps?[deps]:[]).some(dep=>depends(dep,new Set([...visited,name])));
    }
    for(const [name,job] of Object.entries(doc.jobs))if(JSON.stringify(job).includes("secrets."))assert.ok(depends(name),path+" "+name);
  }
  const smoke=parseDocument(read("../.github/workflows/free-agent-smoke.yml")).toJS();
  assert.match(smoke.jobs.smoke.if,/github\.ref == 'refs\/heads\/main'/);
  assert.match(smoke.jobs.smoke.if,/inputs\.handbook_ref == github\.sha/);
  assert.equal(smoke.jobs.smoke.with.handbook_ref,"${{ github.sha }}");
  const resume=parseDocument(read("../.github/workflows/agent-resume.yml")).toJS();
  assert.equal(resume.jobs.resume.if,true);
  assert.equal(resume.jobs.resume.if,true);
});

test("canonical delivery controller never falls back to unauthenticated verdicts or deletes a branch on merge",()=>{
  const loop=read("../scripts/loop.mjs");
  assert.doesNotMatch(loop,/--delete-branch|policy === undefined \? (all|prComments)/);
  assert.match(loop,/const eligible = verdictEvidence\(prComments, policy, "rex", pr.headRefOid/);
  assert.match(loop,/const evidenceFor = \(role\) => verdictEvidence\(prComments, policy, role, pr.headRefOid/);
  assert.match(loop,/waiting for authorized exact-head release review/);
  assert.match(loop,/Deployment and post-merge checks are not yet verified/);
  assert.doesNotMatch(loop,/if \(reviewerIds !== undefined\)/);
});

test("qualification prompt suppresses conflicting report/verdict prose and has_report tolerates pagination and clock skew",()=>{
  const worker=read("../.github/workflows/agent-worker.yml");
  assert.ok(worker.includes('if [ -z "$QUALIFICATION_FIXTURE" ]; then'));
  assert.match(worker,/Qualification override \(supersedes all earlier formatting, verdict, and reporting instructions\): output ONLY a single line starting with QUALIFICATION_JSON:/);
  assert.ok(worker.includes('MIN_COMMENT_EPOCH=$((STARTED_EPOCH - 10))'));
  assert.ok(worker.includes('Read-only report verification diagnostics:'));

  const doc=parseDocument(worker).toJS();
  const step=doc.jobs.agent.steps.find(s=>s.name==="Publish and verify read-only completion report");
  assert.ok(step);
  // Extract has_report() and verification parameters from the workflow step and exercise pagination + 10s skew.
  const root=mkdtempSync(join(tmpdir(),"worker-report-"));
  try{
    const bin=join(root,"bin");
    mkdirSync(bin);
    writeFileSync(join(bin,"gh"),`#!/usr/bin/env bash
if [ "$1" = "api" ] && [ "$2" = "--paginate" ]; then
  printf '%s\n%s\n' "$PAGE1" "$PAGE2"
  exit 0
fi
exit 1
`,{mode:0o755});
    const runHasReport=scriptEnv=>spawnSync("bash",["-c",`
set -euo pipefail
STARTED_AT="2026-12-01T08:00:10Z"
STARTED_EPOCH=$(date -d "$STARTED_AT" +%s)
MIN_COMMENT_EPOCH=$((STARTED_EPOCH - 10))
RUN_URL="https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/999"
MARKER="[Arjun — AI CPTO]"
RECEIPT="Run: $RUN_URL (attempt 1)"
COMMENT_ID=""
${step.run.slice(step.run.indexOf("has_report()"),step.run.indexOf("if ! has_report;"))}
has_report
`],{encoding:"utf8",env:{PATH:`${bin}:${process.env.PATH}`,GITHUB_REPOSITORY:"appsworld2027/parent-plus-ai-org",NUMBER:"126",...scriptEnv}});
    const passSkew=runHasReport({
      PAGE1:JSON.stringify([{id:1,user:{login:"other"},created_at:"2026-12-01T08:00:05Z",body:"old"}]),
      PAGE2:JSON.stringify([{id:2,user:{login:"github-actions[bot]"},created_at:"2026-12-01T08:00:05Z",body:"[Arjun — AI CPTO]\n\nQUALIFICATION_JSON: {\"ok\":true}\n\nRun: https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/999 (attempt 1)"}])
    });
    assert.equal(passSkew.status,0,passSkew.stderr);
    const failOutsideSkew=runHasReport({
      PAGE1:"[]",
      PAGE2:JSON.stringify([{id:3,user:{login:"github-actions[bot]"},created_at:"2026-12-01T07:59:50Z",body:"[Arjun — AI CPTO]\n\nQUALIFICATION_JSON: {\"ok\":true}\n\nRun: https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/999 (attempt 1)"}])
    });
    assert.notEqual(failOutsideSkew.status,0);
    const diagResult=spawnSync("bash",["-c",`
set -euo pipefail
STARTED_AT="2026-12-01T08:00:10Z"
STARTED_EPOCH=$(date -d "$STARTED_AT" +%s)
MIN_COMMENT_EPOCH=$((STARTED_EPOCH - 10))
RUN_URL="https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/999"
MARKER="[Arjun — AI CPTO]"
RECEIPT="Run: $RUN_URL (attempt 1)"
COMMENT_ID=""
verified=false
${step.run.slice(step.run.indexOf('if [ "$verified" != true ]; then'),step.run.indexOf('if [ "${{ inputs.stage_override }}"'))}
`],{encoding:"utf8",env:{PATH:`${bin}:${process.env.PATH}`,GITHUB_REPOSITORY:"appsworld2027/parent-plus-ai-org",NUMBER:"126",PAGE1:"[]",PAGE2:"[]"}});
    assert.equal(diagResult.status,1);
    assert.match(diagResult.stdout,/Read-only report verification diagnostics: issue=#126 .*min_epoch=/);
    assert.match(diagResult.stdout,/::error::Workflow could not verify its read-only report comment\./);
  }finally{rmSync(root,{recursive:true,force:true});}
});

test("free-worker preflight resolves each qualified route through FCC and only admits a verified tool call",()=>{
  const worker=read("../.github/workflows/agent-worker.yml");
  const step=worker.slice(worker.indexOf("          mapfile -t candidates"),worker.indexOf('          FREE_MODEL="$MODEL_ROUTE"'));
  assert.ok(step.includes('for candidate in "${candidates[@]}"'));
  assert.ok(step.includes("prepare-worker-provider.mjs"));
  assert.ok(step.includes("HTTP_STATUS"));
  assert.ok(step.includes('.model == $model'));
  assert.ok(step.includes('.type=="tool_use" and .name=="report_ready"'));
  assert.ok(step.includes('.input=={"ready":true}'));
  assert.ok(step.includes('kill "$FCC_PID"'));
  assert.ok(step.includes('rm -f "$HOME/.fcc/.env"'));
  assert.ok(step.includes("No qualified free provider passed the actual FCC adapter tool-call preflight"));
  assert.doesNotMatch(step,/api\.groq\.com|NVIDIA_NIM_API_KEY/);
  const adapter=read("../scripts/provider-adapter.mjs");
  assert.match(adapter,/PROVIDER_MAX_ATTEMPTS: "1"/);
});



// Explicit alternate qualification routes may transmit only the fixed synthetic fixture.
test("trial-only qualification routing is exact, synthetic and no-fallback", () => {
  const doc = parseDocument(read("../.github/workflows/agent-worker.yml")).toJS();
  const input=doc.on.workflow_call.inputs.qualification_route;
  const wrapper=parseDocument(read("../.github/workflows/role-qualification.yml")).toJS();
  assert.equal(wrapper.on.workflow_dispatch.inputs.qualification_route.default,"");
  assert.equal(wrapper.jobs.qualify.with.qualification_route,"${{ inputs.qualification_route }}");
  assert.equal(input.type,"string"); assert.equal(input.default,"");
  const step=name=>doc.jobs.agent.steps.find(x=>x.name===name);
  const readItem=step("Read item");
  assert.match(readItem.run,/Explicit qualification route requires a canonical fixture and no recovery claim/);
  assert.match(readItem.run,/Qualification requires the dedicated synthetic issue in read-only AI Org, without stage or feature override/);
  assert.match(readItem.run,/jq -er '\.prompt' \/tmp\/qualification-input\.json > \/tmp\/body\.md/);
  const eligibility=step("Verify provider eligibility before any inference");
  assert.equal(eligibility.env.QUALIFICATION_ROUTE,"${{ inputs.qualification_route }}");
  assert.equal(eligibility.env.QUALIFICATION_FIXTURE,"${{ inputs.qualification_fixture }}");
  assert.equal(eligibility.env.TOOL_MODE,"${{ inputs.tool_mode }}");
  assert.equal(eligibility.env.AI_ORG_QUALIFICATION_PROVIDER_ELIGIBILITY,"${{ vars.AI_ORG_QUALIFICATION_PROVIDER_ELIGIBILITY }}");
  const route=step("Route"); assert.equal(route.env.QUALIFICATION_ROUTE,"${{ inputs.qualification_route }}");
  const run=doc.jobs.agent.steps.find(x=>x.name?.startsWith("Run agent with the selected free provider"));
  assert.equal(run.env.QUALIFICATION_ROUTE,"${{ inputs.qualification_route }}");
  assert.match(run.run,/Explicit qualification route requires one exact candidate; fallback is forbidden/);
  assert.ok(run.run.indexOf("verify-qualification-route-now.mjs")<run.run.indexOf("nohup fcc-server"));
  assert.match(run.run,/Current exact-route eligibility or zero-price verification failed; no provider inference attempted/);
  const override=run.run.indexOf('PROMPT=$(jq -er');
  const invoke=run.run.indexOf('timeout "$STRATEGY_WALL_SECONDS" sudo -u ai-org-readonly');
  assert.ok(override>run.run.lastIndexOf('PROMPT="$PROMPT')&&invoke>override);
  assert.match(run.run,/SYSTEM_PROMPT=\/tmp\/agent-logs\/qualification-system\.md/);
  assert.match(run.run,/You are a synthetic role benchmark participant/);
  assert.match(run.run,/--tools "" --allowedTools ""/);
  assert.match(run.run,/Tool-enabled client is not admitted until controller isolation is proven/);
});

test("qualification route shell gates reject fallback, non-fixture scope and stale catalogue before FCC",()=>{
  const doc=parseDocument(read("../.github/workflows/agent-worker.yml")).toJS();
  const steps=doc.jobs.agent.steps;
  const readItem=steps.find(x=>x.name==="Read item").run;
  const start=readItem.indexOf('if [ -n "$QUALIFICATION_ROUTE" ]');
  const scope=readItem.slice(start,readItem.indexOf('if [ -n "$QUALIFICATION_FIXTURE" ]; then',start));
  assert.ok(scope.includes("no recovery claim"));
  const env={PATH:process.env.PATH,QUALIFICATION_ROUTE:"kilo/example:free",QUALIFICATION_FIXTURE:"kiran-v1",RECOVERY_CLAIM:""};
  for(const [overrides,ok] of [[{},true],[{QUALIFICATION_FIXTURE:""},false],[{RECOVERY_CLAIM:"123"},false],[{QUALIFICATION_ROUTE:"",QUALIFICATION_FIXTURE:""},true]]){
    const r=spawnSync("bash",["-c","set -euo pipefail\n"+scope],{encoding:"utf8",env:{...env,...overrides}});
    assert.equal(r.status===0,ok,r.stderr||r.stdout);
  }
  const run=steps.find(x=>x.name?.startsWith("Run agent with the selected free provider")).run;
  const begin=run.indexOf('if [ -n "$QUALIFICATION_ROUTE" ]; then');
  const guard=run.slice(begin,run.indexOf("admitted=false",begin));
  assert.ok(guard.includes("verify-qualification-route-now.mjs"));
  const prelude='set -euo pipefail\nread -r -a candidates <<< "$CANDIDATES"\nnode() { printf "catalogue check\\n"; return "$VERIFY_STATUS"; }\n';
  const base={...env,TOOL_MODE:"readonly",FREE_MODEL:"kilo/example:free",CANDIDATES:"kilo/example:free",VERIFY_STATUS:"0"};
  const cases=[
    [{},true,true],
    [{TOOL_MODE:"standard"},false,false],
    [{QUALIFICATION_FIXTURE:""},false,false],
    [{CANDIDATES:"kilo/example:free groq/other"},false,false],
    [{CANDIDATES:"groq/other"},false,false],
    [{FREE_MODEL:"groq/other"},false,false],
    [{VERIFY_STATUS:"1"},false,true],
    [{QUALIFICATION_ROUTE:""},true,false]
  ];
  for(const [overrides,ok,verify] of cases){
    const r=spawnSync("bash",["-c",prelude+guard],{encoding:"utf8",env:{...base,...overrides}});
    assert.equal(r.status===0,ok,r.stderr||r.stdout);
    assert.equal(r.stdout.includes("catalogue check"),verify,r.stdout);
  }
});

test("the automatic reminder pilot reuses only the approved intent and immutable reviewed bytes", () => {
  const root = mkdtempSync(join(tmpdir(), "reminder-replay-"));
  const project = new URL("../", import.meta.url);
  const run = (idea, snapshot, output) => {
    const intake = join(root, "intake.json");
    writeFileSync(intake, JSON.stringify({
      productRepository: "appsworld2027/disposable-pilot-repo",
      ideaId: "IDEA-20261202-acde0123",
      founderIdea: idea,
    }));
    return spawnSync(process.execPath, ["scripts/reminder-pilot.mjs", intake, join(root, output)], {
      cwd: project, encoding: "utf8", env: { ...process.env, AI_ORG_REMINDER_APPROVED_SNAPSHOT: snapshot },
    });
  };
  const approved = "Founder preview pilot for the disposable reminder app. Add a filter for pending and completed reminders. Keep All as the default, preserve the existing reminder list and actions, and show a clear empty state for each filter. Use synthetic reminders only.";
  const local = new URL("../trial/reminder-pilot/approved", import.meta.url).pathname;
  try {
    const result = run(approved, local, "ok");
    assert.equal(result.status, 0, result.stderr);
    const receipt = JSON.parse(readFileSync(join(root, "ok/evidence.json"), "utf8"));
    assert.equal(receipt.reusedApprovedRun, 46882173877);
    assert.deepEqual(receipt.usage, []);
    assert.equal(receipt.independentReview.verdict, "APPROVE");
    assert.match(run("Do not add a filter for pending and completed reminders.", local, "outside").stderr, /outside the bounded/);
    const bad = join(root, "tampered");
    mkdirSync(bad);
    for (const file of ["evidence.json", "reminder-filter.json"]) {
      const bytes = readFileSync(join(local, file), "utf8");
      writeFileSync(join(bad, file), file === "reminder-filter.json" ? bytes + " " : bytes);
    }
    assert.match(run(approved, bad, "invalid").stderr, /Invalid reviewed reminder snapshot/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});


test("contract lock accepts only current-head independent review evidence for recognized assertion corrections", () => {
  const workflow = parseDocument(read("../.github/workflows/contract-lock.yml")).toJS();
  const job = workflow.jobs["contract-lock"];
  assert.equal(workflow.on.workflow_call.inputs["require-independent-review"].default, false);
  assert.equal(workflow.on.workflow_call.inputs["ai-org-ref"].default, "main");
  assert.equal(job.permissions["pull-requests"], "read");
  const handbook = job.steps.find(step => step.name === "Load AI Org handbook");
  assert.equal(handbook.with.ref, "${{ inputs.ai-org-ref }}");
  assert.match(job.if, /github\.event_name == 'pull_request_review'/);
  const checkout = job.steps.find(step => step.name?.startsWith("Check out the product PR"));
  assert.equal(checkout.with.ref, "refs/pull/\${{ github.event.pull_request.number }}/merge");
  const review = job.steps.find(step => step.id === "independent_review");
  assert.equal(review.if, "inputs.require-independent-review");
  assert.match(review.run, /independent-review\.mjs/);
  const lock = job.steps.find(step => step.name === "Check locked acceptance tests");
  assert.match(lock.env.INDEPENDENT_REVIEW_APPROVED, /steps\.independent_review\.outputs\.approved/);
  assert.equal(lock.env.REQUIRE_INDEPENDENT_REVIEW, "${{ inputs.require-independent-review }}");
  assert.equal(lock.env.PR_HEAD_SHA, "\${{ github.event.pull_request.head.sha }}");
});
