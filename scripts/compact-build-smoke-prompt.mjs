#!/usr/bin/env node

let prompt = "";
for await (const chunk of process.stdin) prompt += chunk;

const replacements = [
  [/^- Read the onboarding pack first;.*$/m, "- This exact synthetic build smoke has an explicit file and acceptance scope; follow it without loading onboarding packs or unrelated handovers."],
  [/^- The compact onboarding pack is embedded below.*$/m, "- The bounded smoke task context is supplied below; do not read onboarding files or search unrelated repository documentation."],
  [/^1\. Read the onboarding pack first\..*$/m, "1. Follow the bounded task body and its explicitly listed files. Do not inspect the general onboarding pack or role handbooks for this smoke."],
  [/^## This run: make the locked acceptance tests pass[\s\S]*?^e\. Done = the locked spec and .*$/m, "## This run: bounded synthetic software build smoke\nFollow the exact task body and file scope. No product UI acceptance spec is assigned."],
];

for (const [pattern, replacement] of replacements) {
  if (!pattern.test(prompt)) throw new Error(`Expected smoke prompt directive was missing: ${pattern}`);
  prompt = prompt.replace(pattern, replacement);
}

process.stdout.write(`${prompt.trimEnd()}\n\n## Compact task context\nUse only the current task body and its explicitly listed source, test, and workflow files. Do not load onboarding packs, role handbooks, or unrelated repository documentation. Make the smallest implementation change, run only the task's specified tests and checks, and open a reviewable PR. Preserve free-only routing and do not deploy.\n`);
