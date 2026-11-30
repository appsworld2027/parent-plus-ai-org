# Comprehensive source and Actions consolidation audit — 30 November 2026

**Frozen baseline:** main `7f665fd0bdb3ccd77804aef75762697a1652b589`, integration `7d8de8feee50c5bcb30926da9684edae337309a9`. 60 refs, 78 exact Git trees read with no missing trees, 56 source branches and four retained/work refs. Current #188 remains draft/HOLD under programme gates; no main promotion, deletion, product access, paid or live model calls. This is a source audit, not an operational qualification.

## 1. Actual per-branch source and synchronization

Each source delta is computed by comparing full source and actual fork/merge-base Git blob inventories. C3 PRs #195 and #203 used their real merge bases, not concurrent PR base tips. Source-branch entries: 1,464; 230 exact at integration, 203 evolved, 1,031 absent; zero source deletions not carried. Six original source heads already on main; other historical history retained in tested integration, subject to current Git ancestry check. A branch whose tree differs from current integration may still be fully merged and behind, not a defect. Exact/source code vs evolved/absent is recorded separately from ancestry. Full hashes in branch-index.json and source-deltas-*.tsv files; path entries can repeat across branches.

| Branch | Source delta | Main exact/evolved/absent/deleted/delete-not-carried | Integration same columns | Tree diff main / integration |
|---|---:|---|---|---|
| `Delete/ai/controller-atomic-routing-20261128` | 0 | 0/0/0/0/0 | 0/0/0/0/0 | 10 / 278 |
| `Delete/ai/frontier-database-evaluator-20261127` | 0 | 0/0/0/0/0 | 0/0/0/0/0 | 63 / 311 |
| `ai/contract-f010-quality-drift` | 3 | 0/0/3/0/0 | 0/0/3/0/0 | 61 / 313 |
| `archive/retain-ai-org-source-20261130` | 272 | 0/71/182/0/19 | 249/4/0/19/0 | 272 / 4 |
| `audit/f010-free-alternative-20261129` | 124 | 0/0/124/0/0 | 0/0/124/0/0 | 200 / 422 |
| `audit/f010-independent-red-probes-20261129` | 1 | 0/1/0/0/0 | 0/1/0/0/0 | 77 / 298 |
| `audit/f010-kilo-dev-proof-20261129` | 2 | 0/2/0/0/0 | 0/2/0/0/0 | 77 / 298 |
| `audit/f010-kilo-native-adapter-20261129` | 2 | 0/0/2/0/0 | 0/1/1/0/0 | 77 / 298 |
| `audit/f010-maya-20b-qualification-20261128` | 12 | 0/9/3/0/0 | 3/8/1/0/0 | 71 / 295 |
| `audit/f010-pilot-20261128` | 11 | 0/6/5/0/0 | 0/8/3/0/0 | 76 / 298 |
| `audit/gemini-canonical-router-policy-20261128` | 24 | 2/14/8/0/0 | 10/14/0/0/0 | 67 / 295 |
| `audit/gemini-founder-sync-20261128` | 3 | 0/2/1/0/0 | 1/2/0/0/0 | 60 / 309 |
| `audit/gemini-integrated-nonsecurity-20261128` | 14 | 2/8/4/0/0 | 3/11/0/0/0 | 57 / 302 |
| `audit/gemini-portable-contract-20261128` | 0 | 0/0/0/0/0 | 0/0/0/0/0 | 20 / 283 |
| `audit/gemini-product-path-20261128` | 19 | 2/11/6/0/0 | 5/14/0/0/0 | 62 / 300 |
| `audit/gemini-programme-recovery-20261129` | 5 | 0/4/1/0/0 | 0/4/1/0/0 | 63 / 311 |
| `audit/gemini-quality-evidence-20261128` | 0 | 0/0/0/0/0 | 0/0/0/0/0 | 13 / 278 |
| `audit/gemini-registry-interoperability-20261128` | 22 | 2/13/7/0/0 | 8/14/0/0/0 | 65 / 297 |
| `audit/gemini-runtime-policy-alignment` | 8 | 0/6/2/0/0 | 0/8/0/0/0 | 63 / 310 |
| `audit/runtime-completion-20261128` | 10 | 0/8/2/0/0 | 2/8/0/0/0 | 64 / 308 |
| `audit/runtime-merge-verification-20261130` | 41 | 0/25/16/0/0 | 26/14/1/0/0 | 51 / 253 |
| `feat/frontier-execution-preflight-20261130` | 7 | 0/3/4/0/0 | 5/2/0/0/0 | 179 / 101 |
| `feat/frontier-fcc-offline-probe-20261130` | 4 | 0/1/3/0/0 | 3/1/0/0/0 | 268 / 11 |
| `feat/frontier-fcc-offline-stream-contract-20261130` | 4 | 0/0/4/0/0 | 4/0/0/0/0 | 268 / 7 |
| `feat/frontier-frozen-plan-producer-20261130` | 10 | 10/0/0/0/0 | 6/4/0/0/0 | 0 / 272 |
| `feat/frontier-integration-evaluator-20261127` | 0 | 0/0/0/0/0 | 0/0/0/0/0 | 68 / 316 |
| `feat/frontier-observed-execution-20261130` | 4 | 0/1/3/0/0 | 0/4/0/0/0 | 265 / 14 |
| `feat/frontier-pilot-isolated-harness-20261127` | 26 | 0/8/18/0/0 | 21/5/0/0/0 | 48 / 263 |
| `feat/frontier-review-evaluator-20261127` | 0 | 0/0/0/0/0 | 0/0/0/0/0 | 68 / 316 |
| `fix/frontier-quinn-qa-evaluator-20261130` | 6 | 0/6/0/0/0 | 6/0/0/0/0 | 163 / 129 |
| `fix/stage-method-enforcement-20261128` | 9 | 0/4/5/0/0 | 5/4/0/0/0 | 66 / 305 |
| `integration/all-branches-20261130` | 272 | 0/71/182/0/19 | 253/0/0/19/0 | 272 / 0 |
| `integration/c2-actual-source-20261130` | 7 | 0/3/4/0/0 | 7/0/0/0/0 | 269 / 7 |
| `main` | 0 | 0/0/0/0/0 | 0/0/0/0/0 | 0 / 272 |
| `maintenance/verified-f010-contract-lock-20261129` | 46 | 7/23/16/0/0 | 26/19/1/0/0 | 65 / 269 |
| `maintenance/verified-runtime-integration-20261129` | 41 | 0/25/16/0/0 | 25/15/1/0/0 | 51 / 254 |
| `review/course-doc-preflight-20261128` | 1 | 0/0/1/0/0 | 0/0/1/0/0 | 173 / 378 |
| `review/course-pilot-harness-20261127` | 88 | 0/4/84/0/0 | 10/7/71/0/0 | 172 / 377 |
| `review/frontier-admission-20261127` | 1 | 0/1/0/0/0 | 0/1/0/0/0 | 77 / 324 |
| `review/frontier-artifact-harness-20261127` | 1 | 0/1/0/0/0 | 0/1/0/0/0 | 73 / 321 |
| `review/frontier-dev-artifact-20261127` | 1 | 0/1/0/0/0 | 0/1/0/0/0 | 74 / 321 |
| `review/frontier-nim-lifecycle-20261128` | 12 | 0/0/12/0/0 | 4/4/4/0/0 | 78 / 314 |
| `review/frontier-quinn-artifact-20261127` | 1 | 0/1/0/0/0 | 0/1/0/0/0 | 74 / 321 |
| `review/frontier-ravi-artifact-20261127` | 1 | 0/1/0/0/0 | 0/1/0/0/0 | 69 / 317 |
| `review/frontier-ravi-evaluator-20261127` | 1 | 0/1/0/0/0 | 0/1/0/0/0 | 69 / 317 |
| `review/frontier-rex-artifact-20261127` | 1 | 0/1/0/0/0 | 0/1/0/0/0 | 71 / 319 |
| `review/frontier-role-evaluators-20261127` | 1 | 0/1/0/0/0 | 0/1/0/0/0 | 69 / 317 |
| `review/frontier-sam-artifact-20261127` | 1 | 0/1/0/0/0 | 0/1/0/0/0 | 69 / 317 |
| `review/frontier-tara-artifact-20261127` | 1 | 0/1/0/0/0 | 0/1/0/0/0 | 64 / 312 |
| `review/frontier-tara-nim-20261127` | 1 | 0/1/0/0/0 | 0/1/0/0/0 | 64 / 312 |
| `review/integrated-qualification-20261128` | 24 | 19/5/0/0/0 | 13/10/1/0/0 | 44 / 299 |
| `review/nim-alternate-review-20261128` | 5 | 0/0/5/0/0 | 2/0/3/0/0 | 76 / 319 |
| `review/nim-glm-exact-review-20261128` | 4 | 0/0/4/0/0 | 2/0/2/0/0 | 80 / 319 |
| `review/nim-hybrid-planning-20261128` | 5 | 0/0/5/0/0 | 2/0/3/0/0 | 62 / 309 |
| `review/nim-minimax-review-20261128` | 3 | 0/0/3/0/0 | 0/0/3/0/0 | 71 / 318 |
| `review/nim-per-file-20261128` | 6 | 0/0/6/0/0 | 2/0/4/0/0 | 57 / 308 |
| `review/nim-role-screens-20261128` | 7 | 0/5/2/0/0 | 0/5/2/0/0 | 51 / 306 |
| `review/nim-ultra-exact-review-20261128` | 3 | 0/0/3/0/0 | 0/0/3/0/0 | 68 / 315 |
| `review/nim-ultra-mistral-20261128` | 3 | 0/0/3/0/0 | 0/0/3/0/0 | 65 / 312 |
| `review/openrouter-free-exact-review-20261128` | 834 | 0/0/834/0/0 | 36/3/795/0/0 | 914 / 1078 |

## 2. Absent source classification and why not blindly merge

- 921 trial/fixture artifacts plus 24 trial test entries are historical experiments/evidence; retain exact Git heads, do not activate all experimental branches. 77 historical workflow entries are branch-specific diagnostics or intentionally replaced workflows; registry disposition is verified separately. Five documents: three F010 draft contract docs and two historical decision-file variants, retained by exact source ancestry and prior archive patches rather than passed off as adopted policy.
- Four runtime path entries: two variants of `scripts/discovery-native.mjs` are explicitly supervised experimental live provider calls pinned to old branches, not qualified canonical runtime; retain history, do not activate. `scripts/discovery-packet.mjs` is extracted/evolved at `trial/f010-packet/discovery-packet.mjs` with stricter assignment/path/repo/issue validation and package-registered tests. The original `scripts/execution-strategy-task-model.test.mjs` moved byte-equivalently except corrected import to `tests/execution-strategy-task-model.test.mjs` and is in ai:verify. These decisions are based on actual source diff, not filename similarity.
- The 203 evolved path entries are independently checked in the read-only hosted inventory by literal added-line comparisons (not semantic equivalence); major source variants have been reconciled through the preceding C2 integration PRs and deterministic tests. Keep any historical experiment inactive unless actual qualification and authorization permits promotion.

## 3. Actions rationalization — candidate source

Consolidate four previously separate frontier regression workflow files into existing Organization quality: plan producer (admission/casebook covered once in core quality; preserve plan check name), receipt/PostgreSQL (separate Docker job, exact candidate checkout), Iris browser (same Ubuntu 22.04 sandbox), concept regression (same push-main path trigger), and preserve offline FCC probe (explicit diagnostic PR prefix or manual opt-in only, no external model/net egress). Path routing preserves original gates; rename old paths and incomplete GitHub PR path inventories fail safe to run regression gates. Recovery live remains manual opt-in; new repository inventory is read-only. No active model job is triggered by consolidation. Four obsolete source files removed from integration; their registrations still correspond to main until canonical promotion. The older frontier-planning workflow was already absent from integration. Never disable a workflow still on main or with a live dependency/running job. Historical disabled registrations preserve prior run evidence.

| Retained candidate workflow | Purpose |
|---|---|
| `agent-resume.yml` | Reusable bounded recovery/resume |
| `agent-worker.yml` | Reusable role worker; free-only receipt-gated |
| `ai-agents.yml` | Issue/PR label orchestration and scheduled recovery |
| `ai-loop.yml` | Reusable deterministic outer loop |
| `contract-lock.yml` | Reusable exact test/contract gate |
| `course-pilot.yml` | Guarded isolated Course contract and opt-in pilot |
| `dashboard.yml` | Founder dashboard generation |
| `fcc-smoke.yml` | Explicit adapter smoke |
| `free-agent-smoke.yml` | Explicit free reviewer/builder smoke |
| `frontier-plan.yml` | Explicit immutable producer / frozen plan |
| `handbook-connectivity.yml` | Reusable/manual connectivity verification |
| `mirror.yml` | GitHub → GitLab synchronization |
| `model-trial.yml` | Explicit supervised model/retained-evidence trial |
| `nim-probe.yml` | Explicit supervised NVIDIA capability probe |
| `protected-paths.yml` | Reusable path guard |
| `quality.yml` | All deterministic frontier/core quality, gated isolated and audit jobs |
| `role-qualification.yml` | Explicit synthetic role qualification |
| `safe-trial.yml` | Explicit disposable delivery lifecycle |

**Action-list expectation:** 22 → 18 integration source workflow files, 17 shared with main, 5 main-only pending adoption, 1 candidate-only (Course). Final live registry count and exact workflow IDs are verified through the read-only inventory job and recorded on the merged work PR. No actual branch or workflow-run history deletion. Keep distinct runtime/manual/guard/mirror workflows; do not combine unique authority or secret boundaries for number reduction.

## 4. Recovery and adoption

#188 is still HOLD for valid provider eligibility, 33 scored role runs, full 11-role synthetic delivery, two-lane overlap, fresh-worker recovery and founder-ready preview. Deterministic CI cannot lift those holds. Main remains unchanged. Update archive retention when the new tested integration is verified; archive is an explicit retained ref, not an independent deletion backup because mirror propagates deletes.
