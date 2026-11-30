# Actual source integration — C2 batch 1

Source review is based on exact original commit blobs, not patch ancestry. These are isolated synthetic helpers and tests only, not approved routes, actual agent receipts, or live provider eligibility evidence. No original workflows, secrets, network clients or run scripts were restored. The existing frozen-plan artifact remains associated with its historical exact source revision 6b6902e6ab85a54b7cf0fcf45efbf62ebe350339; future qualification must deliberately select its exact source, and any new plan must be frozen again for the updated source.

| Original source branch | Exact source commit | Extracted implementation and tests |
|---|---|---|
| `review/nim-per-file-20261128` | `da5d190603974f9335647750dc58a48bbdcee32c` | `trial/nim-per-file/transport.mjs`, `trial/nim-per-file/transport.test.mjs` |
| `review/nim-hybrid-planning-20261128` | `2de0edf5503d020096c109afb751032c247dead0` | `trial/nim-hybrid-planning/compile.mjs`, `trial/nim-hybrid-planning/compile.test.mjs` |
| `review/nim-alternate-review-20261128` | `87815da83f8be750fe483c0dc6b6619996d3c17b` | `trial/nim-alternate-review/select.mjs`, `trial/nim-alternate-review/select.test.mjs` |
| `review/nim-glm-exact-review-20261128` | `dc2103aaca5d9e1fd22239f8fe835106338ebaed` | `trial/nim-glm-review/select.mjs`, `trial/nim-glm-review/select.test.mjs` |

All original source refs and archive patches are preserved. The tests are now part of `npm run ai:verify`, invoked by Organization quality. The transport uses an injected callback in fixture-only tests; no invocation provider is configured. Reviewer selection is catalogue filtering, not admission or authorization. The hybrid compiler retains `qualification:false`; planning screen pass is not autonomous execution. CI and independent review remain mandatory before any adoption beyond this integration candidate.

## Batch 2 — OpenRouter exact-review deterministic helpers

Exact source: `54d81f24262bff24b0c9c58c3a3a2092f1ebfdf9` from `review/openrouter-free-exact-review-20261128` (evidence-only). Extracted catalogue filter, future-dependency completion verifier, review-provenance gate and original tests; also three exact synthetic evidence fixtures required by the provenance tests. Catalogue screen is offline and must never be interpreted as provider-enforced billing eligibility. No live provider clients, run scripts or workflows imported. Add adversarial catalogue-type controls before repair. The historical chain verifier requires its original casebook revision and full exact receipt set; it remains held rather than weakening its binding.

Batch 2 red: run 46372141432, one failure in new catalogue-type test. Green: run 46372256057, 11 restored/new tests plus standard and Frontier regressions passed. PR #193 merged into parent at 18be6a4555177d971332c8acfdbb49785c4e2e6b. No model requests or route admission.

## Batch 3 — synthetic release and independent Course grading controls

Source branches `review/frontier-nim-lifecycle-20261128` at `3abf3b39813df9478b2add80024788d5f52e1b9b` and `review/course-pilot-harness-20261127` at `cba56a0b7e39d789d457832ea80f762162c123a6`. Actual synthetic lifecycle fixture, shared contract validators, original release tests and original no-key Course suite grader are recovered. Added exact locked reference behavior tests and adversarial decision/empty-suite tests. No model runners, production data, credential use, provider dispatch, or product access; raw historical reference is a test control, not agent authorship.

Batch 3 red run 46372608898 exposed two release and two grading failures plus a nested test-runner context defect; green run 46372959473 verified 560/560 top-level regression tests and 12/12 original locked behavior tests. PR #194 merged at 63da325d322b553bd31ddba9dc5bd494faffa839. Both quality and GitLab mirror checks succeeded. No live model calls.

## Batch 4 — bounded discovery packet and compact context

Exact historical source `audit/f010-pilot-20261128` at `1738fa8027e094c95aeb944916668588799123fe`, and pure sibling context from `audit/f010-kilo-native-adapter-20261129` at `629987c832e073c2bb8f3330d949411bf642b578`. The pinned brainstorming skill and product-thinking template match the original exact Git blobs. Restore only the deterministic packet compiler and compact sibling index, isolated under `trial/f010-packet/`. Original packet regression plus boundary tests run in ordinary CI. Native network dispatch, session/receipt generation, obsolete issue-specific pre-implementation candidate assertions, and model-selection wiring remain held. Neither a current F010 completion receipt nor route admission is asserted.

F010 contract-lock evidence: the current integration branch contains the complete original independent-probe block (13,008 characters before trim) from `audit/f010-kilo-dev-proof-20261129` commit `056facd2c24b7d38876795a3e4ffdc7a135296e1`, and adds fresh GPT witness controls. The current tests exercise these changes. Do not overwrite newer implementation with the earlier branch.

Batch 4 red (run 46373299289): original code produced contradictory tool/write directions and accepted unsafe folder/repository/issue assignments. Repair those exact failures. Recover the original Course loopback-only synthetic clean and 13 mutant HTML server (source `cba56a0b7e39d789d457832ea80f762162c123a6`), plus syntax/HTTP smoke checks; do not treat this as actual application UI behavior qualification. Its shell grader requiring product checkout is held.

## Branch re-audit (all 50 original refs)

All 50 recorded heads were verified unchanged. Archive compare used each of the 31 recorded source branch base/head pairs; 19 non-archived branches were compared against current main `7f665fd0bdb3ccd77804aef75762697a1652b589`. Six were behind main (no source-only delta); for the other 13, exact Git-tree blob comparison against the integration candidate at Batch 3 established that all changed file paths are present, other than historical `.github/workflows/recovery-live-proof.yml` (four branch comparisons, one unique path). This verifies path presence and exact/evolved status, not universal behavior equivalence. Evolved code receives the current deterministic regression suite.

| Branch | Exact blobs | Evolved paths | Absent paths |
|---|---:|---:|---:|
| `audit/gemini-canonical-router-policy-20261128` | 14 | 14 | 0 |
| `audit/gemini-founder-sync-20261128` | 1 | 2 | 0 |
| `audit/gemini-integrated-nonsecurity-20261128` | 7 | 13 | 0 |
| `audit/gemini-product-path-20261128` | 9 | 16 | 0 |
| `audit/gemini-programme-recovery-20261129` | 1 | 3 | 1 |
| `audit/gemini-registry-interoperability-20261128` | 12 | 14 | 0 |
| `audit/gemini-runtime-policy-alignment` | 0 | 8 | 0 |
| `audit/runtime-completion-20261128` | 2 | 8 | 0 |
| `audit/runtime-merge-verification-20261130` | 27 | 13 | 1 |
| `feat/frontier-pilot-isolated-harness-20261127` | 21 | 6 | 0 |
| `fix/stage-method-enforcement-20261128` | 5 | 4 | 0 |
| `maintenance/verified-f010-contract-lock-20261129` | 27 | 18 | 1 |
| `maintenance/verified-runtime-integration-20261129` | 26 | 14 | 1 |

Remaining source-only holds: eleven mutually incompatible historical model-trial workflow forms, live provider dispatch or qualification controllers and native F010 adapters, old exact replay chains requiring unchanged original artifacts (lifecycle and OpenRouter chain verifier), historical unapproved product discovery documents, explicitly never-merge Course preflight, and legacy route-specific prompts/receipts. Those are not made active by ancestry/archive and are not claimed integrated. Source branches remain untouched. No deletion candidates approved: point b is hold until actual reconciliation, evidence binding and founder review. No merge to main. New C3 qualification must independently freeze the current exact source; older frozen plan cannot qualify this head.

Batch 4: red run 46373299289, green run 46373621618 (567/567 and 12/12 nested). PR #196 merged on top of C3 #195 at `9574bc4025a6bcfb5bf63f4f73e11556b2919b3b`; original Course fixture served all fourteen test variants and failed closed for an unknown mutant. 

## Batch 5 — historical lifecycle origin verification

Restore the three exact origin replay modules from `3abf3b39813df9478b2add80024788d5f52e1b9b` with only the two origin validators exported for offline checks. The original historical plan/build/review artifact IDs 15228523702, 15228459557, 15230395380 are available until 2026-12-27. Verify via temporary key-free read-only workflow against original SHA-256 bindings; run ordinary unit rejection controls. No historical model code executes, no inference or new grade/review issuance, role qualification or deployment. The historical review is verified as origin evidence only; its acceptance cannot qualify this current candidate. The active lifecycle controller and model runner remain held. Remove the temporary retrieval workflow before merging.

Historical provenance workflow run [46374049876](https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46374049876), candidate `3c2514c57a502733554058fe879dae21927ca1d8`: downloaded exactly artifacts 15228523702 / 15228459557 / 15230395380; original contract SHA-256 `00b834ab24edb66767184b0d6fbfeec29ccd4ca5d19a9dbb6014d09632f460f3`, locked tests SHA-256 `c90d628f444c5da54bbb339af3f463f9c939f6f79cae97919e1c98db6a5e0184`. Exact plan-build-review chain verified; all seven tamper checks rejected. No inference or model code execution, no current grade, qualification or role admission. All ordinary quality checks passed (run 46374049797). The temporary workflow is removed; retained CLI operates only on user-provided local historical directories, not a model route. Raw historical artifact downloads were transient, not persisted or published; the original artifacts are currently retained until 2026-12-27.

Batch 5 merged into integration at `b28726dd93b1a71f441f1e5350e57889ed57af7e` (PR #197); final quality run 46374199891 passed 569/569 top-level tests and 12/12 nested locked controls. Temporary workflow absent from candidate tree.

## Batch 6 — exact historical OpenRouter/NIM review repair chain

Source branch `review/openrouter-free-exact-review-20261128`, exact commit `54d81f24262bff24b0c9c58c3a3a2092f1ebfdf9`. The current admission, casebook and planning evaluator and several role definitions have evolved. To avoid weakening historical binding, restore original verifier and its original two tests, freezing only the 16 historical dependencies (four pure source modules, rubric and eleven exact role definitions), plus 30 exact synthetic evidence files. Two unchanged current helpers are also recorded in the Git-blob manifest. All 48 fixture/dependency blob identities are checked in ordinary CI. The frozen directory is NOT an active runtime source, route eligibility or current qualification. New chain verification must pass without changing historical hashes or relaxing requirements. No live provider or product code.

## C2 cleanup preparation

Automated retention audit, 27 obsolete PR closures and 41 historical workflow disables verified. Durable original artifact bytes now preserved and repeat-tested. See `trial/branch-archive/deletion-readiness.md` and companion JSON. No branch deletion, main merge, provider invocation or human review. Tag creation was denied; only six main-ancestor original heads are preliminary in-repo deletion candidates; retain all integration-only heads until stable retention is established.
