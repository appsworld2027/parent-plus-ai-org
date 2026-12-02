// On-demand specialist capability packs for the 11 AI Org roles (P0-B).
import { existsSync, readFileSync } from "node:fs";

const PACK_URL = new URL("../governance/CAPABILITY_PACKS.json", import.meta.url);

function loadPacks() {
  if (!existsSync(PACK_URL)) return [];
  const data = JSON.parse(readFileSync(PACK_URL, "utf8"));
  return Array.isArray(data.packs) ? data.packs : [];
}

export const CAPABILITY_PACKS = Object.freeze(loadPacks());
const PACK_BY_ID = new Map(CAPABILITY_PACKS.map((p) => [p.id, p]));

const DEFAULT_STAGE_PACKS = Object.freeze({
  "ai:discovery": ["market-research", "product-analytics"],
  "ai:plan": ["security-privacy", "performance-scalability", "tech-docs-dx"],
  "ai:design": ["ux-research", "accessibility-visual"],
  "ai:database": ["security-privacy", "performance-scalability"],
  "ai:integration": ["security-privacy", "sre-observability", "tech-docs-dx"],
  "ai:tests": ["security-privacy", "accessibility-visual"],
  "ai:qa": ["ux-research", "accessibility-visual", "security-privacy"],
  "ai:review": ["security-privacy", "performance-scalability"],
  "ai:release-ops": ["sre-observability", "tech-docs-dx"],
});

export function selectCapabilityPacks({ role, stage = "", task = "", explicitPacks = [] } = {}) {
  const text = String(task || "").toLowerCase();
  const selected = new Map();

  for (const id of explicitPacks || []) {
    const pack = PACK_BY_ID.get(id);
    if (!pack) throw new Error(`Unknown capability pack: ${id}`);
    if (role && !pack.allowedRoles.includes(role)) {
      throw new Error(`Role ${role} is not authorized to invoke capability pack ${id}`);
    }
    selected.set(id, pack);
  }

  for (const id of DEFAULT_STAGE_PACKS[stage] || []) {
    const pack = PACK_BY_ID.get(id);
    if (pack && (!role || pack.allowedRoles.includes(role))) {
      selected.set(id, pack);
    }
  }

  for (const pack of CAPABILITY_PACKS) {
    if (role && !pack.allowedRoles.includes(role)) continue;
    if (pack.triggerKeywords.some((kw) => text.includes(kw))) {
      selected.set(pack.id, pack);
    }
  }

  return [...selected.values()];
}

export function renderCapabilityPackPrompt(packs = []) {
  if (!packs.length) return "";
  return [
    "## Invoked Specialist Capability Packs",
    ...packs.map(
      (p) => `- **${p.name} (${p.id})**: ${p.promptProtocol} Required evidence: ${p.requiredDeliverables.join(", ")}.`
    ),
  ].join("\n");
}
