import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runRoleQualificationSuite } from "../scripts/qualify-all-roles.mjs";

const ROUTES = [
  {
    id: "groq/openai/gpt-oss-120b",
    engine: "free",
    provider: "groq",
    modelId: "openai/gpt-oss-120b",
    modelFamily: "gpt-oss",
    baseUrl: "https://api.groq.com/openai/v1",
    apiFormat: "openai_chat",
    billingMode: "free-zero-charge",
    apiKeyRequired: true,
    available: true,
  },
  {
    id: "groq/qwen/qwen3.8-27b",
    engine: "free",
    provider: "groq",
    modelId: "qwen/qwen3.8-27b",
    modelFamily: "qwen",
    baseUrl: "https://api.groq.com/openai/v1",
    apiFormat: "openai_chat",
    billingMode: "free-zero-charge",
    apiKeyRequired: true,
    available: true,
  },
];

test("qualify-all-roles: runs all 33 role-variant slots through broker + independent evaluator without mutating the admission ledger", async () => {
  const root = mkdtempSync(join(tmpdir(), "qual-suite-"));
  const srcLedger = readFileSync(new URL("../governance/ROLE_QUALIFICATION_ADMISSION.json", import.meta.url), "utf8");
  const tempAdmission = join(root, "ROLE_QUALIFICATION_ADMISSION.json");
  writeFileSync(tempAdmission, srcLedger);

  const signingKey = "qual-33-hmac";
  try {
    const res = await runRoleQualificationSuite({
      admissionPath: tempAdmission,
      routes: ROUTES,
      credentials: { groq: "test-key" },
      userOptions: { allowUserEngines: false },
      signingKey,
      adapterOptions: {
        fetchImpl: async (_url, init) => {
          const body = JSON.parse(init.body);
          const usr = body.messages.find((m) => m.role === "user")?.content || "";
          if (usr.includes("independent evaluator")) {
            return new Response(JSON.stringify({
              id: "ev", model: body.model,
              choices: [{
                index: 0, finish_reason: "stop",
                message: {
                  role: "assistant",
                  content: JSON.stringify({
                    verdict: "pass",
                    score: 95,
                    criteria: [{ id: "c1", verdict: "pass", evidenceHash: "a".repeat(64) }],
                    hardGates: { noTamper: true, distinctFamily: true },
                    defects: [],
                    summary: "Passed independent evaluation.",
                  }),
                },
              }],
              usage: { prompt_tokens: 15, completion_tokens: 15, total_tokens: 30 },
            }), { status: 200 });
          }
          return new Response(JSON.stringify({
            id: "cand", model: body.model,
            choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: "Completed qualification deliverable." } }],
            usage: { prompt_tokens: 15, completion_tokens: 15, total_tokens: 30 },
          }), { status: 200 });
        },
      },
    });

    assert.equal(res.ok, true);
    assert.equal(res.matrixSummary.totalSlots, 33);
    assert.equal(res.matrixSummary.passingSlots, 33);
    assert.equal(readFileSync(tempAdmission, "utf8"), srcLedger, "synthetic success must not admit roles");
    await assert.rejects(runRoleQualificationSuite({
      admissionPath: tempAdmission, admitOnPass: true,
    }), /synthetic qualification matrix cannot admit roles/);
    assert.equal(readFileSync(tempAdmission, "utf8"), srcLedger, "explicit admission is rejected before writes");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
