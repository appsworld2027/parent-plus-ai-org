import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { agentInfo, buildPrompt } from "../scripts/agent-router.mjs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const charter = read("FOUNDER_OPERATING_CHARTER.md");
const standard = read("governance/PERSONAL_OPERATING_STANDARD.md");
const dashboard = read("governance/FOUNDER_DASHBOARD.md");
const recovery = read("governance/SESSION_RECOVERY.md");
const scheduledReport = read(".ai/cezar/workflows/daily-founder-report.yaml");
const agents = read("AGENTS.md");
const claude = read("CLAUDE.md");
const worker = read(".github/workflows/agent-worker.yml");

const modelPolicy = JSON.parse(read("governance/AUTONOMY_POLICY.json")).execution.modelFreedom;
const modelFreedomSpec = read("governance/MODEL_PROVIDER_AGNOSTIC_ROUTING.md");
const providerReceiptSpec = read("governance/PROVIDER_ELIGIBILITY_RECEIPT_SCHEMA.md");

test("founder model policy is provider-agnostic with paid inference as the only model-use prohibition", () => {
  assert.equal(modelPolicy.providerSelection, "provider-agnostic");
  assert.deepEqual(modelPolicy.providerAllowlist, []);
  assert.deepEqual(modelPolicy.modelAllowlist, []);
  assert.equal(modelPolicy.discoverProviders, true);
  assert.equal(modelPolicy.discoverModels, true);
  assert.equal(modelPolicy.preferencesAreAdvisory, true);
  assert.equal(modelPolicy.paidInferenceAllowed, false);
  assert.equal(modelPolicy.paidFallbackAllowed, false);
  assert.match(charter, /any free model from any provider/i);
  assert.match(agents, /There is no provider allowlist or model allowlist/i);
  assert.match(agents, /provider-neutral FCC adapter/i);
  assert.match(read("governance/FREE_AGENT_SYSTEM_PROMPT.md"), /There is no provider allowlist or model allowlist/i);
  assert.match(modelFreedomSpec, /Any provider can be registered through an adapter contract/);
  assert.match(providerReceiptSpec, /There is no provider or model allowlist/);
  assert.match(providerReceiptSpec, /AI_ORG_PROVIDER_CREDENTIALS/);
  assert.match(read("governance/FREE_MODEL_ROUTING.md"), /Provider allowlist \| none/);
  assert.match(read("governance/FREE_MODEL_ROUTING.md"), /Runtime migration \| provider-neutral-readonly-worker-wired-live-route-qualification-pending-standard-tool-isolation-pending/);
});


test("repository sources declare the governance and operating-standard precedence", () => {
  assert.match(charter, /authoritative governance source/);
  assert.match(charter, /higher-priority platform instructions/i);
  assert.match(charter, /explicit founder decisions/);
  assert.match(charter, /Escalate only external gates that require human action, new paid inference/);
  assert.match(charter, /Share credentials with authorized recipients through an approved secret manager/);
  assert.match(agents, /merge into the recorded parent when applicable automated checks pass/);
  assert.doesNotMatch(agents, /human approvals are satisfied/);
  assert.match(agents, /production releases autonomously after exact-commit verification/);
  assert.doesNotMatch(agents, /per-release founder approval is required/);
  assert.match(agents, /Founder Operating Charter is the canonical AI Org governance policy/);
  assert.match(agents, /PERSONAL_OPERATING_STANDARD\.md/);
  assert.match(claude, /@AGENTS\.md/);
});

test("the concise standard covers lifecycle, evidence, portable handover, direct dashboard and runtime limits", () => {
  for (const action of ["CONTINUE", "COMPACT", "SWITCH", "ESCALATE"]) assert.ok(standard.includes(action));
  assert.match(standard, /Verify persistence at its durable source/);
  assert.match(standard, /portable handover/);
  assert.match(standard, /directly in the conversation/);
  assert.match(dashboard, /When rich delivery is unsupported or unconfirmed, emit the complete Markdown template/);
  assert.match(standard, /do not implicitly propagate/);
  assert.match(standard, /defaults that input to `main`/);
  assert.match(agents, /Engineering milestones give outcome, quick overview, evidence, implications, and next action/);
  assert.match(agents, /without adding a full health section to routine replies/);
  assert.match(agents, /standards\/FOUNDER_RESPONSE\.md/);
  assert.doesNotMatch(agents, /Parent-plus-\/main\/ai-workspace\/instructions\/examples\/FOUNDER_RESPONSE_REFERENCE/);
  assert.match(dashboard, /Use this dashboard only for substantive operating reviews, scheduled reports, milestone summaries, and readiness assessments/);
});

test("the scheduled GitHub path loads the canonical handbook with compact task-specific context", () => {
  assert.ok(worker.includes("description: Branch/tag of the AI Org handbook to use"));
  assert.ok(worker.includes("default: main"));
  assert.ok(worker.includes("path: .ai-org-handbook"));
  assert.ok(worker.includes("SYSTEM_PROMPT=.ai-org-handbook/governance/FREE_AGENT_SYSTEM_PROMPT.md"));
  assert.ok(worker.includes('"$SYSTEM_PROMPT" /home/ai-org-readonly/system.md'));
  assert.match(worker,/if \[ -n "\$QUALIFICATION_ROUTE" \]; then\n\s+# Trial-only routes must not receive the private onboarding pack,/);
  assert.ok(worker.includes("SYSTEM_PROMPT=/tmp/agent-logs/qualification-system.md"));
  assert.ok(worker.includes("--system-prompt-file /home/ai-org-readonly/system.md"));
  assert.ok(worker.includes('exec claude "$@"\' _ --bare -p'));
  assert.ok(worker.includes("Publish and verify read-only completion report"));
  assert.ok(worker.includes("The workflow publishes it as the issue comment"));
  assert.ok(worker.includes("## Compact onboarding pack"));
  assert.ok(worker.includes("cat .ai-org-runtime/onboarding.md"));
  assert.ok(worker.includes("Read-only mode: never write or post comments."));
  const prompt = buildPrompt({ agent: agentInfo("dev-coder"), number: 1, isPR: false, repo: "o/r", stage: "ai:build" });
  assert.ok(prompt.includes("compact onboarding pack is embedded below in this initial prompt"));
  assert.ok(prompt.toLowerCase().includes("do not attempt to access `/tmp/onboarding.md`"));
  assert.ok(prompt.includes("Read the onboarding pack first"));
  assert.ok(prompt.includes(".ai-org-handbook/org/agents/dev-coder.md"));
  assert.ok(!prompt.includes("Read `.ai-org-handbook/governance/PERSONAL_OPERATING_STANDARD.md`"));
  assert.ok(!prompt.includes("Read `.ai-org-handbook/governance/FOUNDER_DASHBOARD.md`"));
  for (const action of ["CONTINUE", "COMPACT", "SWITCH", "ESCALATE"]) assert.ok(prompt.includes(action));
  assert.ok(prompt.includes("If a required role or policy source is absent"));
  assert.ok(prompt.includes("Use the Founder Dashboard standard only for substantive operating reviews"));
  assert.ok(prompt.includes("technical explanations or evidence-led blocker reports"));
  assert.ok(prompt.includes("Do not claim delivery to a founder conversation"));
});

test("reusable agent workflows allow public development execution while retaining route eligibility", () => {
  const caller = read(".github/workflows/ai-agents.yml");
  assert.ok(caller.includes("permissions: {}"));
  assert.ok(!caller.includes("secrets: inherit"));
  assert.doesNotMatch(caller, /(?:CLAUDE_CODE_OAUTH_TOKEN|CODEX_AUTH_JSON):/);
  assert.ok(caller.includes("GROQ_API_KEY: ${{ secrets.GROQ_API_KEY }}"));
  assert.ok(caller.includes("AI_ORG_PROVIDER_CREDENTIALS: ${{ secrets.AI_ORG_PROVIDER_CREDENTIALS }}"));
  assert.ok(!caller.includes("NVIDIA_NIM_API_KEY"));
  assert.doesNotMatch(read(".github/workflows/agent-resume.yml"), /secrets\.GROQ_API_KEY|HAS_GROQ|hasGroq/);
  assert.ok(worker.includes("AI_ORG_PROVIDER_ELIGIBILITY"));
  assert.ok(!caller.includes("id-token: write"));

  const routeStart = worker.indexOf("      - name: Route");
  const prepareStart = worker.indexOf("      - name: Prepare the product workspace", routeStart);
  assert.ok(routeStart >= 0 && prepareStart > routeStart);
  const route = worker.slice(routeStart, prepareStart);
  assert.ok(route.includes("ENGINE_FREE: ${{ steps.provider_eligibility.outputs.eligible == 'true' && steps.execution_boundary.outputs.admitted == 'true' }}"));
  assert.ok(route.includes("AI_ORG_PROVIDER_CREDENTIALS: ${{ secrets.AI_ORG_PROVIDER_CREDENTIALS }}"));
  assert.doesNotMatch(route, /ENGINE_(?:GROQ|NVIDIA):/);
  assert.doesNotMatch(route, /ENGINE_(?:CLAUDE|CODEX)|CLAUDE_CODE_OAUTH_TOKEN|CODEX_AUTH_JSON/);
  assert.ok(worker.includes('GROQ_API_KEY: ${{ secrets.GROQ_API_KEY }}'));
  assert.doesNotMatch(worker, /NVIDIA_NIM_API_KEY|integrate\.api\.nvidia\.com/);
  assert.ok(worker.includes("sha256sum -c -"));
  assert.ok(worker.includes("free_claude_code-6.19.56-*.whl"));
  assert.ok(worker.includes("prepare-worker-provider.mjs"));
  assert.ok(worker.includes("FCC_MODEL"));
  assert.ok(worker.includes("Actual FCC provider tool-call preflight: PASS"));
  assert.ok(worker.includes("prepare-worker-provider.mjs"));
  assert.ok(worker.includes('MARKER="ai-org:paused"'));
  const resume = read(".github/workflows/agent-resume.yml");
  assert.doesNotMatch(resume, /github\.event\.repository\.private|UNATTENDED_AGENTS/);
  for (const label of ["ai:lane-a", "ai:lane-b", "ai:design", "ai:database", "ai:integration", "ai:release-ops", "ai:tests-review", "ai:tests-signoff"]) {
    assert.ok(resume.includes(label), `resume must cover ${label}`);
  }
  assert.doesNotMatch(worker, /Run agent with Claude Code|Run agent with Codex|CODEX_AUTH_JSON|CLAUDE_CODE_OAUTH_TOKEN/);
});

test("scheduled work does not claim an interactive founder report was delivered", () => {
  assert.match(standard, /Scheduled workers cannot assume access to the founder conversation/);
  assert.match(standard, /do not claim a conversational report was delivered/);
});

test("interactive recovery and scheduled reports resolve the same canonical template", () => {
  for (const source of [agents, charter, standard, recovery, scheduledReport]) {
    assert.match(source, /FOUNDER_DASHBOARD\.md/);
  }
  assert.match(scheduledReport, /apply the canonical template/);
  assert.match(scheduledReport, /If the template is missing, report the missing source/);
  assert.deepEqual(
    [...dashboard.matchAll(/^### (.+)$/gm)].map(([, heading]) => heading),
    [
      "Founder attention required", "Executive KPIs", "✓ Completed outcomes",
      "▶ Currently executing", "◷ Remaining work and blockers", "◈ Quality and security",
      "Resource intelligence", "Session health", "Execution schedule",
      "Ready for founder testing", "Next action", "Supporting evidence",
    ],
  );
});

test("autonomy rule keeps its escalation limits; role tiers set effort while subagents inherit the selected free model", () => {
  assert.match(agents, /Never ask the founder to approve a task, sub-feature/);
  assert.match(agents, /Follow actual platform permissions and external repository owner rules/);
  assert.match(agents, /protected-paths\.yml` workflow is advisory only/);
  assert.match(agents, /material blockers that agents cannot resolve with delegated access/);
  const registry = JSON.parse(read("orchestration/agent-registry.json")).agents;
  assert.equal(registry.length, 11);
  const model = (slug) => {
    const roleCard = read(`.claude/agents/${slug}.md`);
    return [roleCard.match(/^model: ([a-z]+)$/m)?.[1], roleCard.match(/^effort: ([a-z]+)$/m)?.[1]];
  };
  assert.deepEqual(model("arjun-cpto"), ["inherit", "high"]);
  assert.deepEqual(model("dev-coder"), ["inherit", "medium"]);
  assert.deepEqual(model("kiran-pjm-a"), ["inherit", "low"]);
  for (const a of registry) {
    const roleCard = read(`.claude/agents/${a.agentId}.md`);
    assert.match(roleCard, /^model: inherit$/m, a.agentId);
    assert.doesNotMatch(roleCard, /^model: (?:opus|sonnet|haiku)$/m, a.agentId);
  }
  assert.equal(existsSync(new URL("../.codex", import.meta.url)), false);
  assert.match(read("scripts/sync-agents.mjs"), /model: inherit/);
});

test("cross-repository private handbook checkout uses a read-only deploy key without persisting it", () => {
  for (const path of [".github/workflows/agent-worker.yml", ".github/workflows/ai-loop.yml", ".github/workflows/handbook-connectivity.yml", ".github/workflows/contract-lock.yml"]) {
    const workflow = read(path);
    assert.ok(workflow.includes("AI_ORG_HANDBOOK_SSH_KEY:") && workflow.includes("required: false"));
    assert.ok(workflow.includes("Detect AI Org handbook visibility"));
    assert.ok(workflow.includes("Authorization: Bearer $GITHUB_TOKEN"));
    assert.ok(workflow.includes("steps.handbook_visibility.outputs.private == 'true'"));
    assert.ok(workflow.includes("HANDBOOK_ACCESS: ${{ secrets.AI_ORG_HANDBOOK_SSH_KEY != '' }}"));
    assert.ok(workflow.includes("ssh-key: ${{ github.repository != 'appsworld2027/parent-plus-ai-org' && steps.handbook_visibility.outputs.private == 'true' && secrets.AI_ORG_HANDBOOK_SSH_KEY || '' }}"));
    assert.ok(workflow.includes("token: ${{ github.token }}"));
    assert.ok(workflow.includes("persist-credentials: false"));
    assert.ok(!workflow.includes("AI_ORG_HANDBOOK_TOKEN"));
  }
  const smoke = read(".github/workflows/handbook-connectivity.yml");
  assert.match(smoke, /contents: read/);
  assert.doesNotMatch(smoke, /NVIDIA_NIM_API_KEY|CODEX_AUTH_JSON|CLAUDE_CODE_OAUTH_TOKEN/);
  assert.doesNotMatch(smoke, /CODEX_AUTH_JSON|CLAUDE_CODE_OAUTH_TOKEN/);
  assert.match(smoke, /git rev-parse HEAD/);
});
