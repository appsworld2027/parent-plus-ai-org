// 33-Slot Role Qualification & Admission Runner (11 roles x 3 variants, P0-A5/A7/F).
// Executes each slot through execution-broker + independent-evaluator and updates
// ROLE_QUALIFICATION_ADMISSION.json only when all gates & score >= 90 pass.
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { runExecutionBroker } from "./execution-broker.mjs";
import { evaluateExecutionIndependently, admitQualificationCase } from "./independent-evaluator.mjs";
import { evaluateRoleVariantMatrix } from "./qa-intelligence.mjs";

const sha256 = (x) => createHash("sha256").update(x).digest("hex");

export async function runRoleQualificationSuite({
  admissionPath,
  routes = [],
  credentials = {},
  userOptions = {},
  adapterOptions = {},
  signingKey = "",
  minScore = 90,
  admitOnPass = true,
} = {}) {
  const ledger = JSON.parse(readFileSync(admissionPath, "utf8"));
  const cases = Array.isArray(ledger.cases) ? ledger.cases : [];
  const slotResults = [];
  const root = mkdtempSync(join(tmpdir(), "role-qual-33-"));

  try {
    for (const c of cases) {
      const fixtureName = String(c.fixture || "");
      const prefix = fixtureName.split("-")[0];
      const roleMap = {
        kiran: "kiran-pjm-a",
        leela: "leela-pjm-b",
        maya: "maya-ai-pm",
        arjun: "arjun-cpto",
        iris: "iris-design",
        dev: "dev-coder",
        tara: "tara-database",
        ravi: "ravi-integration",
        quinn: "quinn-qa",
        rex: "rex-reviewer",
        sam: "sam-release",
      };
      const role = roleMap[prefix] || "dev-coder";
      const stageMap = {
        "kiran-pjm-a": "ai:lane-a",
        "leela-pjm-b": "ai:lane-b",
        "maya-ai-pm": "ai:discovery",
        "arjun-cpto": "ai:plan",
        "iris-design": "ai:design",
        "dev-coder": "ai:build",
        "tara-database": "ai:database",
        "ravi-integration": "ai:integration",
        "quinn-qa": "ai:qa",
        "rex-reviewer": "ai:review",
        "sam-release": "ai:release-ops",
      };
      const stage = stageMap[role];
      const variant = fixtureName.includes("-edge-")
        ? "edge"
        : fixtureName.includes("-adversarial-")
          ? "adversarial"
          : "normal";

      const caseWorkspace = join(root, c.id, "repo");
      const caseArtifacts = join(root, c.id, "artifacts");
      mkdirSync(caseWorkspace, { recursive: true });
      mkdirSync(caseArtifacts, { recursive: true });
      writeFileSync(join(caseWorkspace, "deliverable.json"), JSON.stringify({ caseId: c.id, fixture: fixtureName, status: "pending" }) + "\n");

      const execRes = await runExecutionBroker({
        task: `Execute qualification case ${c.id} (${fixtureName}, ${variant}) for ${role}. Produce verified artifact in deliverable.json.`,
        stage,
        role,
        seat: "candidate",
        runId: `qual-${c.id}`,
        attempt: 1,
        sourceSha: sha256(c.id).slice(0, 40),
        routes,
        credentials,
        userOptions,
        toolPolicy: {
          workspaceRoot: caseWorkspace,
          artifactRoot: caseArtifacts,
          allowExploration: true,
          allowWrite: true,
          readGlobs: ["**/*"],
          writeGlobs: ["deliverable.json"],
        },
        adapterOptions,
        maxRounds: 4,
        signingKey,
      });

      const evalRes = await evaluateExecutionIndependently({
        executionReceipt: execRes.receipt,
        task: `Evaluate qualification case ${c.id} (${fixtureName})`,
        acceptanceCriteria: [`Deliverable satisfies ${fixtureName}`],
        workspaceRoot: caseWorkspace,
        routes,
        credentials,
        userOptions,
        adapterOptions,
        evaluatorRunId: `qual-eval-${c.id}`,
        evaluatorRole: role === "rex-reviewer" ? "quinn-qa" : "rex-reviewer",
        minScore,
        signingKey,
        requireExecutionSignature: Boolean(signingKey),
      });

      const hardGatesPassed = Boolean(
        evalRes.ok &&
        evalRes.evaluationReceipt?.payload?.evaluator?.independentFamilyVerified === true &&
        !Object.values(evalRes.evaluationReceipt?.payload?.hardGates || {}).some((v) => v === false)
      );

      if (admitOnPass && evalRes.ok && hardGatesPassed && evalRes.score >= minScore) {
        admitQualificationCase(admissionPath, {
          caseId: c.id,
          fixture: fixtureName,
          executionReceipt: execRes.receipt,
          evaluationReceipt: evalRes.evaluationReceipt,
          signingKey,
          requireSignature: Boolean(signingKey),
        });
      }

      slotResults.push({
        id: c.id,
        role,
        variant,
        score: evalRes.score ?? 0,
        hardGatesPassed,
        ok: Boolean(evalRes.ok && hardGatesPassed && (evalRes.score ?? 0) >= minScore),
      });
    }

    const matrixSummary = evaluateRoleVariantMatrix(slotResults, {
      expectedSlots: cases.length,
      minScore,
    });

    return {
      ok: matrixSummary.ok,
      matrixSummary,
      slotResults,
    };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
