import test from "node:test";
import assert from "node:assert/strict";
import { CAPABILITY_PACKS, selectCapabilityPacks, renderCapabilityPackPrompt } from "../scripts/capability-packs.mjs";

test("capability-packs: covers all 8 specialist domains and enforces role authorization", () => {
  assert.equal(CAPABILITY_PACKS.length, 8);

  const mayaPacks = selectCapabilityPacks({
    role: "maya-ai-pm",
    stage: "ai:discovery",
    task: "Assess competitor pricing and retention funnel metrics",
  });
  assert.ok(mayaPacks.some((p) => p.id === "market-research"));
  assert.ok(mayaPacks.some((p) => p.id === "product-analytics"));

  const irisPacks = selectCapabilityPacks({
    role: "iris-design",
    stage: "ai:design",
    task: "Design responsive screen with WCAG keyboard accessibility",
  });
  assert.ok(irisPacks.some((p) => p.id === "ux-research"));
  assert.ok(irisPacks.some((p) => p.id === "accessibility-visual"));

  // Unauthorized role cannot explicitly invoke unrelated pack
  assert.throws(() => selectCapabilityPacks({
    role: "kiran-pjm-a",
    explicitPacks: ["security-privacy"],
  }), /not authorized/i);

  const rendered = renderCapabilityPackPrompt(mayaPacks);
  assert.match(rendered, /Market Research/);
  assert.match(rendered, /Product Analytics/);
});
