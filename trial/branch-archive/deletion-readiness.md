# C2 branch deletion readiness — 2026-11-30

**No branch deletion or main merge authorized or performed. No human review or external model call.** This supersedes the historical cleanup table, not its recorded source SHAs. Current canonical main remains `7f665fd0bdb3ccd77804aef75762697a1652b589`. The retained draft integration is PR #188. All 50 original and three additional C3 source heads were hash/ancestry-checked on the tested candidate. Two squash-merged C3 original histories were added as parents only after verifying each of their 16 changed blobs matched the actual corresponding prior merged version; no source tree was replaced.

## Executive disposition

- **6 SAFE_CANDIDATE_IN_REPO**: original exact heads are ancestors of main, no open PR dependencies, no literal active-script/workflow/policy branch references in main or the audited candidate, no GitLab MRs at the mirrored repo. Not authorization to delete.
- **40 RETAIN_INTEGRATION_ONLY**: original exact heads are reachable in the separately retained draft integration but not in main. Hold until main contains the exact history or a separately authorized durable reference is verified. Historical-only absent paths are intentional held experiments/data, not active implementation.
- **4 BLOCKED_OPEN_PR**: still tied to PRs #187, #185, #180 or #130.
- Three additional C3 branches are retained as integration-only (all exact heads now reachable and no live literal references). Keep main, integration and C2 work branch. 56 branches accounted for.
- A retention-tag create attempt returned HTTP 403; it was not retried or bypassed. Classic branch protection was also inaccessible (403). No external product repository was accessed; external dependency visibility is limited to the AI Org repo and its GitLab mirror. Before any deletion, re-run live ref/PR checks, honor protection and exact source retention. GitLab synchronization propagates deletions, so it is not an independent deletion backup.

## Original branches

Source compare = actual original source base→head delta; EXACT/EVOLVED/ABSENT count the candidate paths at the recorded source revision, not proof of semantic equivalence. Full per-file audit is reproducible via scripts/branch-retention-audit.mjs; successful run [46376463252](https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46376463252), report SHA-256 `e14cf59115853d579ff325ec65beba62658c8236daf2c8281c795ecf074add90`. All branch SHAs in companion JSON.

| Branch | Head | Exact / evolved / absent | Main ancestor | Open PR | Disposition |
|---|---|---:|---|---|---|
| `ai/contract-f010-quality-drift` | `229d47675` | 0/0/3 | no | — | RETAIN_INTEGRATION_ONLY |
| `ai/controller-atomic-routing-20261128` | `922ffe461` | 0/0/0 | yes | — | SAFE_CANDIDATE_IN_REPO |
| `ai/frontier-database-evaluator-20261127` | `2f29db417` | 0/0/0 | yes | — | SAFE_CANDIDATE_IN_REPO |
| `audit/f010-free-alternative-20261129` | `f860343e1` | 0/0/124 | no | — | RETAIN_INTEGRATION_ONLY |
| `audit/f010-independent-red-probes-20261129` | `706e2c014` | 0/1/0 | no | — | RETAIN_INTEGRATION_ONLY |
| `audit/f010-kilo-dev-proof-20261129` | `056facd2c` | 0/2/0 | no | — | RETAIN_INTEGRATION_ONLY |
| `audit/f010-kilo-native-adapter-20261129` | `629987c83` | 0/1/1 | no | — | RETAIN_INTEGRATION_ONLY |
| `audit/f010-maya-20b-qualification-20261128` | `d45ce7df8` | 3/8/1 | no | — | RETAIN_INTEGRATION_ONLY |
| `audit/f010-pilot-20261128` | `1738fa802` | 0/8/3 | no | — | RETAIN_INTEGRATION_ONLY |
| `audit/gemini-canonical-router-policy-20261128` | `5ec936bac` | 10/14/0 | no | — | RETAIN_INTEGRATION_ONLY |
| `audit/gemini-founder-sync-20261128` | `a7b3530b2` | 1/2/0 | no | — | RETAIN_INTEGRATION_ONLY |
| `audit/gemini-integrated-nonsecurity-20261128` | `3871fb563` | 3/11/0 | no | — | RETAIN_INTEGRATION_ONLY |
| `audit/gemini-portable-contract-20261128` | `c62281f8d` | 0/0/0 | yes | — | SAFE_CANDIDATE_IN_REPO |
| `audit/gemini-product-path-20261128` | `ece8c6d35` | 5/14/0 | no | — | RETAIN_INTEGRATION_ONLY |
| `audit/gemini-programme-recovery-20261129` | `83615e69a` | 1/3/1 | no | #180 | BLOCKED_OPEN_PR |
| `audit/gemini-quality-evidence-20261128` | `38840fe41` | 0/0/0 | yes | — | SAFE_CANDIDATE_IN_REPO |
| `audit/gemini-registry-interoperability-20261128` | `fbca76055` | 8/14/0 | no | — | RETAIN_INTEGRATION_ONLY |
| `audit/gemini-runtime-policy-alignment` | `9e7bdb1d2` | 0/8/0 | no | — | RETAIN_INTEGRATION_ONLY |
| `audit/runtime-completion-20261128` | `4d066707e` | 2/8/0 | no | — | RETAIN_INTEGRATION_ONLY |
| `audit/runtime-merge-verification-20261130` | `c5c8c5794` | 27/13/1 | no | #187 | BLOCKED_OPEN_PR |
| `feat/frontier-integration-evaluator-20261127` | `d0e924aeb` | 0/0/0 | yes | — | SAFE_CANDIDATE_IN_REPO |
| `feat/frontier-pilot-isolated-harness-20261127` | `e7475ef05` | 21/6/0 | no | #130 | BLOCKED_OPEN_PR |
| `feat/frontier-review-evaluator-20261127` | `3ed337eac` | 0/0/0 | yes | — | SAFE_CANDIDATE_IN_REPO |
| `fix/stage-method-enforcement-20261128` | `b7aa9319b` | 5/4/0 | no | — | RETAIN_INTEGRATION_ONLY |
| `maintenance/verified-f010-contract-lock-20261129` | `974eac586` | 27/18/1 | no | — | RETAIN_INTEGRATION_ONLY |
| `maintenance/verified-runtime-integration-20261129` | `ebaa91ec3` | 26/14/1 | no | #187, #185 | BLOCKED_OPEN_PR |
| `review/course-doc-preflight-20261128` | `158e8add7` | 0/0/1 | no | — | RETAIN_INTEGRATION_ONLY |
| `review/course-pilot-harness-20261127` | `cba56a0b7` | 10/7/71 | no | — | RETAIN_INTEGRATION_ONLY |
| `review/frontier-admission-20261127` | `ccef1b77d` | 0/1/0 | no | — | RETAIN_INTEGRATION_ONLY |
| `review/frontier-artifact-harness-20261127` | `83f44ae6a` | 0/1/0 | no | — | RETAIN_INTEGRATION_ONLY |
| `review/frontier-dev-artifact-20261127` | `b2f78aeaf` | 0/1/0 | no | — | RETAIN_INTEGRATION_ONLY |
| `review/frontier-nim-lifecycle-20261128` | `3abf3b398` | 4/4/4 | no | — | RETAIN_INTEGRATION_ONLY |
| `review/frontier-quinn-artifact-20261127` | `f80ebbc3d` | 0/1/0 | no | — | RETAIN_INTEGRATION_ONLY |
| `review/frontier-ravi-artifact-20261127` | `3369e1755` | 0/1/0 | no | — | RETAIN_INTEGRATION_ONLY |
| `review/frontier-ravi-evaluator-20261127` | `0a64f574a` | 0/1/0 | no | — | RETAIN_INTEGRATION_ONLY |
| `review/frontier-rex-artifact-20261127` | `093ea4b9c` | 0/1/0 | no | — | RETAIN_INTEGRATION_ONLY |
| `review/frontier-role-evaluators-20261127` | `9615cc466` | 0/1/0 | no | — | RETAIN_INTEGRATION_ONLY |
| `review/frontier-sam-artifact-20261127` | `7fa0eb5d4` | 0/1/0 | no | — | RETAIN_INTEGRATION_ONLY |
| `review/frontier-tara-artifact-20261127` | `fc2bbba62` | 0/1/0 | no | — | RETAIN_INTEGRATION_ONLY |
| `review/frontier-tara-nim-20261127` | `5d4861976` | 0/1/0 | no | — | RETAIN_INTEGRATION_ONLY |
| `review/integrated-qualification-20261128` | `8301d3e7e` | 13/10/1 | no | — | RETAIN_INTEGRATION_ONLY |
| `review/nim-alternate-review-20261128` | `87815da83` | 2/0/3 | no | — | RETAIN_INTEGRATION_ONLY |
| `review/nim-glm-exact-review-20261128` | `dc2103aac` | 2/0/2 | no | — | RETAIN_INTEGRATION_ONLY |
| `review/nim-hybrid-planning-20261128` | `2de0edf55` | 2/0/3 | no | — | RETAIN_INTEGRATION_ONLY |
| `review/nim-minimax-review-20261128` | `de58e2a82` | 0/0/3 | no | — | RETAIN_INTEGRATION_ONLY |
| `review/nim-per-file-20261128` | `da5d19060` | 2/0/4 | no | — | RETAIN_INTEGRATION_ONLY |
| `review/nim-role-screens-20261128` | `415aff1a0` | 0/5/2 | no | — | RETAIN_INTEGRATION_ONLY |
| `review/nim-ultra-exact-review-20261128` | `c8bdb260d` | 0/0/3 | no | — | RETAIN_INTEGRATION_ONLY |
| `review/nim-ultra-mistral-20261128` | `03398e98b` | 0/0/3 | no | — | RETAIN_INTEGRATION_ONLY |
| `review/openrouter-free-exact-review-20261128` | `54d81f242` | 36/3/795 | no | — | RETAIN_INTEGRATION_ONLY |

## Additional branches

| Branch | Disposition |
|---|---|
| `feat/frontier-frozen-plan-producer-20261130` | RETAIN_INTEGRATION_ONLY; prior code merged and original exact head retained |
| `fix/frontier-quinn-qa-evaluator-20261130` | RETAIN_INTEGRATION_ONLY; prior code merged and original exact head retained |
| `feat/frontier-execution-preflight-20261130` | RETAIN_INTEGRATION_ONLY; prior code merged and original exact head retained |
| `main` | RETAIN canonical |
| `integration/all-branches-20261130` | RETAIN draft candidate #188 |
| `integration/c2-actual-source-20261130` | RETAIN merged work ref |

## Reconciled PRs

Closed without merge (27): #139, #142, #143, #146, #151, #152, #153, #157, #158, #159, #160, #162, #163, #165, #168, #169, #171, #172, #173, #174, #175, #176, #177, #178, #179, #181, #182. 20 explicit historical/integration-only drafts; seven superseded runtime PRs (#174, #173, #172, #171, #169, #165, #163). Actual 7 PR patches checked against current source; later stronger discovery baseline/remote receipt verification, contract root, authenticated founder decisions and Cezar fail-closed policy preserve or extend modified hunks. Their original heads and branches remain. Retain #187 #185 #180 for live recovery and #130 Course qualification. #188 draft remains. No live provider eligibility implied.

## Workflow cleanup

Actual registry 99 entries at original snapshot, 64 active, 35 disabled. Disabled and verified 41 obsolete registrations after checking both tracked source trees, reusable workflow triggers, references and running jobs. First attempt yielded 8 confirmations and a ninth state confirmation failure; idempotent bounded retry [46377224608](https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46377224608) verified all 41. One new temporary artifact-preservation workflow was subsequently self-disabled. Final registry verified in [46378011121](https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46378011121): **100 registrations, 23 active (all tracked in main or candidate), 77 disabled**. No historical run records deleted. Main-only `frontier-planning.yml` retained while main is unchanged; its exact deterministic test is already in candidate Organization quality. Candidate-only Course pilot remains; manual provider-dependent active workflow definitions not dispatched. Temporary mutation and inventory files removed before merge.

## Evidence retention

The original three issue #150 artifact ZIPs expire in December 2026. All eight required original byte payloads (12,240 bytes) are committed under `trial/issue150-lifecycle/evidence/historical-origins/`, with SHA-1 Git blob IDs and SHA-256 manifest. The new ordinary test executes only the historical provenance validator, not original model code; original chain and seven tamper rejections reproduced with no new inference. The OpenRouter chain frozen fixture from #198 already includes 48 exact blobs. Other historical source/evidence remains accessible via exact original heads and integration ancestry. Never treat archive preservation as current admission.

## Checkpoint

This report is an exact-date snapshot, not a standing authorization to delete. Final post-merge CI and current ref/PR mirror confirmation will be attached to PR #199. Live Course/recovery/agent qualification and merging main remain separate. No background execution is claimed.
