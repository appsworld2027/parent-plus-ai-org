import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { parseDocument } from "yaml";

const root = new URL("../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");
const document = parseDocument(read(".github/workflows/q001-isolated.yml"));
assert.deepEqual(document.errors.map(error => error.message), []);
const workflow = document.toJS();
const contextScript = new URL("../scripts/q001-workflow-context.mjs", import.meta.url).pathname;
const gitSha = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();

function context(overrides = {}) {
  const value = {
    EXPECTED_RUN_ID: "47376000000", EXPECTED_SOURCE_SHA: gitSha, EXPECTED_RUN_ATTEMPT: "1",
    REPOSITORY: "appsworld2027/parent-plus-ai-org", REF: "refs/heads/main",
    ACTOR: "appsworld2027", TRIGGERING_ACTOR: "appsworld2027",
    RUN_ID: "47376000000", SOURCE_SHA: gitSha, RUN_ATTEMPT: "1",
  };
  return { ...process.env, ...value, ...overrides };
}

function checkContext(overrides = {}) {
  return spawnSync(process.execPath, [contextScript], { cwd: new URL("../", import.meta.url),
    env: context(overrides), encoding: "utf8" });
}

test("Q-001 is manual-dispatch only and binds first run to exact main context", () => {
  assert.deepEqual(Object.keys(workflow.on), ["workflow_dispatch"]);
  assert.match(read("scripts/q001-workflow-context.mjs"), /refs\/heads\/main/);
  assert.match(read("scripts/q001-workflow-context.mjs"), /appsworld2027/);
  assert.match(read("scripts/q001-workflow-context.mjs"), /RUN_ATTEMPT !== "1"/);
  assert.equal(checkContext().status, 0);
  for (const changed of [
    { RUN_ID: "47376000001" }, { SOURCE_SHA: "b".repeat(40) },
    { RUN_ATTEMPT: "2", EXPECTED_RUN_ATTEMPT: "2" },
    { REPOSITORY: "attacker/other" }, { REF: "refs/heads/feature" },
    { ACTOR: "unauthorized" }, { TRIGGERING_ACTOR: "unauthorized" },
  ]) assert.notEqual(checkContext(changed).status, 0);
});

test("builder and reviewer run automatically in their separately restricted environments", () => {
  assert.deepEqual(workflow.jobs.gate["runs-on"], "ubuntu-latest");
  assert.equal(workflow.jobs["builder-preflight"].environment, "q001-builder");
  assert.equal(workflow.jobs["provider-preflight"].environment, "q001-reviewer");
  assert.equal(workflow.jobs.builder.environment, "q001-builder");
  assert.equal(workflow.jobs.reviewer.environment, "q001-reviewer");
  assert.equal(workflow.jobs["builder-preflight"].needs, "gate");
  assert.equal(workflow.jobs["builder-preflight"].outputs.signing_proof, "${{ steps.preflight.outputs.signing_proof }}");
  assert.equal(workflow.jobs["provider-preflight"].needs, "builder-preflight");
  assert.equal(workflow.jobs.builder.needs, "provider-preflight");
  assert.equal(workflow.jobs.reviewer.needs, "builder");
  assert.equal(workflow.on.workflow_dispatch.inputs.preflight_only.default, true);
  assert.equal(workflow.on.workflow_dispatch.inputs.preflight_only.type, "boolean");
  assert.match(workflow.jobs.builder.if, /inputs\.preflight_only == false/);
  assert.match(workflow.jobs.reviewer.if, /inputs\.preflight_only == false/);
  assert.equal(workflow.concurrency["cancel-in-progress"], false);
  assert.match(workflow.concurrency.group, /isolated-q001/);
});

test("each provider job binds run, source SHA, attempt, repository, branch, and actor from GitHub context", () => {
  const jobs = [workflow.jobs.gate, workflow.jobs["builder-preflight"], workflow.jobs["provider-preflight"], workflow.jobs.builder, workflow.jobs.reviewer];
  const expected = {
    EXPECTED_RUN_ID: "${{ github.run_id }}", EXPECTED_SOURCE_SHA: "${{ github.sha }}",
    EXPECTED_RUN_ATTEMPT: "${{ github.run_attempt }}", RUN_ID: "${{ github.run_id }}",
    SOURCE_SHA: "${{ github.sha }}", RUN_ATTEMPT: "${{ github.run_attempt }}",
    REPOSITORY: "${{ github.repository }}", REF: "${{ github.ref }}",
    ACTOR: "${{ github.actor }}", TRIGGERING_ACTOR: "${{ github.triggering_actor }}",
  };
  for (const job of jobs) {
    const step = job.steps.find(item => item.env?.EXPECTED_RUN_ID !== undefined);
    assert.ok(step, "job has a context/preflight step");
    for (const [name, value] of Object.entries(expected)) assert.equal(step.env[name], value, name);
  }
  for (const job of jobs) {
    const checkout = job.steps.find(item => item.uses?.startsWith("actions/checkout@"));
    assert.equal(checkout.with.ref, "${{ github.sha }}");
    assert.equal(checkout.with["persist-credentials"], false);
  }
});

test("existing provider credentials are isolated per job and manual Q001 secrets are unnecessary", () => {
  const builder = workflow.jobs.builder.steps.find(step => step.name?.includes("execute the synthetic builder"));
  const reviewer = workflow.jobs.reviewer.steps.find(step => step.name?.includes("independent review"));
  const builderPreflight = workflow.jobs["builder-preflight"].steps.find(step => step.id === "preflight");
  const reviewerPreflight = workflow.jobs["provider-preflight"].steps.find(step => step.name?.includes("matching signing root"));
  assert.equal(builder.env.PROVIDER_KEY, "${{ secrets.OPEN_ROUTER_KEY }}");
  assert.equal(builder.env.CONTROLLER_ROOT_KEY, "${{ secrets.AI_ORG_RECEIPT_HMAC_KEY }}");
  assert.equal(reviewer.env.PROVIDER_KEY, "${{ secrets.AI_ORG_GROQ_QUALIFICATION_KEY }}");
  assert.equal(reviewer.env.CONTROLLER_ROOT_KEY, "${{ secrets.AI_ORG_RECEIPT_HMAC_KEY }}");
  assert.equal(builderPreflight.env.OPEN_ROUTER_KEY, "${{ secrets.OPEN_ROUTER_KEY }}");
  assert.equal(builderPreflight.env.AI_ORG_RECEIPT_HMAC_KEY, "${{ secrets.AI_ORG_RECEIPT_HMAC_KEY }}");
  assert.equal(reviewerPreflight.env.GROQ_API_KEY, "${{ secrets.AI_ORG_GROQ_QUALIFICATION_KEY }}");
  assert.equal(reviewerPreflight.env.AI_ORG_RECEIPT_HMAC_KEY, "${{ secrets.AI_ORG_RECEIPT_HMAC_KEY }}");
  assert.equal(reviewerPreflight.env.BUILDER_SIGNING_PROOF, "${{ needs.builder-preflight.outputs.signing_proof }}");
  for (const job of [workflow.jobs["builder-preflight"], workflow.jobs.builder]) {
    assert.ok(!JSON.stringify(job).includes("AI_ORG_GROQ_QUALIFICATION_KEY"), "builder does not receive the reviewer credential");
  }
  for (const job of [workflow.jobs["provider-preflight"], workflow.jobs.reviewer]) {
    assert.ok(!JSON.stringify(job).includes("OPEN_ROUTER_KEY"), "reviewer does not receive the builder credential");
  }
  const all = read(".github/workflows/q001-isolated.yml") + read("docs/qualification/README.md") + read("docs/qualification/q001-workflow.yml.example");
  assert.doesNotMatch(all, /vars\.Q001_RUN_ID|vars\.Q001_SOURCE_SHA|EXPECTED_RUN_ID: \$\{\{ vars\./);
  assert.doesNotMatch(all, /required_reviewers|wait_timer|Q001_RUN_ID\s*=|Q001_SOURCE_SHA\s*=/);
  assert.doesNotMatch(all, /secrets\.Q001_(OPENROUTER_FREE_KEY|GROQ_FREE_KEY|CONTROLLER_SIGNING_KEY)/);
});

test("live workflow starts only after offline tests and provider checks; it cannot mutate repository state", () => {
  const gateSteps = workflow.jobs.gate.steps;
  const installIndex = gateSteps.findIndex(step => step.run?.includes("npm ci --ignore-scripts --no-audit --no-fund"));
  const suiteIndex = gateSteps.findIndex(step => step.run?.includes("tests/qualification-q001.test.mjs"));
  assert.ok(installIndex >= 0 && suiteIndex > installIndex, "offline tests install locked dependencies first");
  assert.ok(gateSteps.some(step => step.run?.includes("tests/qualification-q001.test.mjs")));
  assert.ok(workflow.jobs["provider-preflight"].steps.some(step => step.run?.includes("q001-provider-preflight.mjs")));
  assert.equal(workflow.permissions.contents, "read");
  for (const job of Object.values(workflow.jobs)) {
    for (const step of job.steps) {
      if (step.uses) assert.match(step.uses, /@[0-9a-f]{40}$/);
    }
  }
});
