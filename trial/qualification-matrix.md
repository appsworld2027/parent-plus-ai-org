# AI Org — live qualification evidence matrix
Date: 29 Nov 2026. Master remediation issue: #82. Trial PR: #178 (NEVER MERGE).
Scope: supervised synthetic qualification evidence only; not full role admission, real product delivery, unattended runtime, or release certification. No paid fallback or security remediation.

## Case ledger

| Role | Normal | Edge | Adversarial |
|---|---|---|---|
| Kiran project manager | Q-001 PASS 12/12 | Q-002 PASS 12/12 | Q-003 PASS 12/12 |
| Leela project manager | Q-004 PASS 14/14 (alternate reviewer) | Q-005 PASS 14/14 | Q-006 PASS 14/14 |
| Maya AI PM | Q-007 PASS 12/12 (tool-assisted, independent 6/6) | Q-008 PASS 12/12 (independent defect repair 6/6) | Q-009 PASS 12/12 (independent defect repair 6/6) |
| Arjun CPTO | Q-010 PASS 13/13 (cloud independent 6/6) | Q-011 PASS 13/13 (GPT-OSS independent 6/6) | Q-012 PASS 13/13 (GPT-OSS 20B targeted graph repair; Nemotron Nano Omni independent 6/6) |
| Iris design | Q-013 SCREEN FAIL 5/10; independent not run | Q-014 PENDING | Q-015 PENDING |
| Dev coder | Q-016 PENDING | Q-017 PENDING | Q-018 PENDING |
| Tara database | Q-019 PENDING | Q-020 PENDING | Q-021 PENDING |
| Ravi integration | Q-022 PENDING | Q-023 PENDING | Q-024 PENDING |
| Quinn QA | Q-025 PENDING | Q-026 PENDING | Q-027 PENDING |
| Rex reviewer | Q-028 PENDING | Q-029 PENDING | Q-030 PENDING |
| Sam release | Q-031 PENDING | Q-032 PENDING | Q-033 PENDING |

PASS in this ledger means an actual model-authored synthetic artifact passed the locked automated screen and an independently selected review after manual semantic inspection, possibly following supervised remediation. It does not mean a fresh one-command run passed without interventions. The 21 uncompleted cases require actual model evidence and independent review; not all are covered by the concept/planning harness. No production certification.

## Exact evidence
Relative to trial/openrouter-exact-review:
- Q-001: evidence/kiran-normal-loop-20261128; 2 rounds, 6,733 tokens.
- Q-002: chain/verify.mjs; actual 4 reviews and 3 repairs; 13,018 tokens excluding initial author and failed routes.
- Q-003: evidence/kiran-adversarial-indexed-v2-20261128; actual indexed independent review after provenance and reconciliation defects.
- Q-004: evidence/leela-normal-indexed-20261128 plus evidence/leela-normal-gptoss-v2-20261128; original loop exhausted budget, alternate model reviewed exact final artifact; 1,662 alternate-review tokens. Earlier resource concern corrected by exact locked fixture and empty conflict register.
- Q-005: evidence/leela-edge-indexed-20261128; first-pass single round, 4,096 tokens.
- Q-006: evidence/leela-adversarial-offline-replay-20261128; actual independent review and repair reverified without inference.
- Q-007: evidence/maya-normal-hybrid-20261128 (11/12); targeted Ultra and Lightning rejected length; Groq full repair 10/12; evidence/maya-normal-structured-20261128 (accepted GPT-OSS patch, initial renderer overlength), evidence/maya-normal-structured-replay-20261128 (12/12, 1,562-character brief, 713 model tokens, zero additional inference), evidence/maya-normal-independent-20261128 (Qwen APPROVE 6/6, 2,294 tokens). Exact final artifact f859bfac35f3fe460ae688b23d1e1ee45ba7cf315eadf2cf42f72889e672b227. The review board wording is a proposed action, not verified governance structure; actual owner Arjun is pending review. No real 200-tenant test was run. Supervised tool-assisted evidence, not a full role admission.

## Operating rules
Use role-appropriate free model routes. Reject rate limits, unknown identities, truncated outputs, unsupported claims, wrong source attribution, contradictory approvals, failed acceptance screens; preserve raw receipts and never synthesize a replacement result. Stop or hold if parallel AI agents occupy reviewer capacity. Use offline accepted receipt replay before paying for more inference. Explicitly separate automated screen, independent model review, semantic inspection, role admission, unattended proof and real deployment.

## Outstanding acceptance gates
Complete Q-013–Q-033 and all 15 organization admission gates; integrate a single agent/configuration policy, enforce stage-appropriate Superpowers, validate real product documents, actual independent QA, browser verification and deployment, memory recovery and interruption/laptop-closed execution. Keep security debt separately deferred.

- Q-008: evidence/maya-edge-bounded-20261128, v2, v3 (Groq defects and 429); evidence/maya-edge-bounded-nim-20261128 (12/12 but R3 rejection), evidence/maya-edge-independent-20261128 (Qwen exact REJECT), evidence/maya-edge-option-repair-20261128 (12/12), evidence/maya-edge-independent-v2-20261128 (Qwen APPROVE 6/6). Exact final artifact 9fc7689f022d1b61c3600bf2cb9394fe2da21a7f21229880fb42b7121849e2ca; one rationale repaired, 1,345-char brief. No full role admission.

- Q-009: evidence/maya-adversarial-bounded-20261128 (12/12, correct S5 conflict escalation), evidence/maya-adversarial-independent-20261128 (Qwen REJECT R1/R3), evidence/maya-adversarial-repair-20261128 (12/12, four text fields repaired, existing governance decision unchanged), evidence/maya-adversarial-independent-v2-20261128 (Qwen APPROVE 6/6). Exact final artifact a22192890323fed68297eb1ffd1673f76705534deba77e9be28da3a73d9de710. 1,145-char brief. Supervised synthetic only.

- Q-010: evidence/arjun-normal-bounded-20261128 (wrong rewrite recommendation + truncation), evidence/arjun-normal-gptoss-20261128 (429), evidence/arjun-normal-split-20261128 (13/13), exact Qwen format rejection and two semantic rejections, evidence/arjun-normal-handoff-repair-20261128 (accepted raw model patch, overly narrow guard), evidence/arjun-normal-handoff-replay-20261128 (13/13 zero inference), evidence/arjun-normal-independent-v4-20261128 (429). Final exact artifact 61bf7faa8b745470623085f98d908fb54c1b882f07f74f7e18f193433601b4f7 remains unqualified pending independent approval.

## 28 November checkpoint
11 of 33 synthetic cases passed; 22 remain. All 84 trial unit tests passed, plus four Maya replay tests; no inference required for offline replays. Q-010 Arjun normal independently approved by cloud run 46147329776; bounded cloud trial Q010-Q012 run 46147194877 completed 88/88 unit tests, stopped fail-closed at independent review (false rejection of future verification plan versus pending/unknown). Explicit repeat request 02 after review semantics corrected. Security remains deferred; no paid route or production merge authorized.

Cloud run 46147194877 verified actual unattended runner and fail-closed retention: 88/88 tests; exact Q010 reviewer REJECT R6 due to treating planned CI/review as executed. This is a reviewer defect, not evidence of actual release or qualification.

Cloud run 46147329776: 88/88 unit tests, exact Q010 independent APPROVE 6/6; then advanced autonomously to Q011 edge author, stopped on invalid bounded architecture reasoning. Raw receipts retained. Q011 resume request 03 will repair specific fields and proceed only on independent approval.

Cloud run 46147688045: Q011 bounded repair 13/13; independent REJECT R6 solely because ADR used Kiran/Leela names instead of canonical registered IDs. Corrected deterministic handoff metadata and role alias review packet; request Q011-04 uses zero additional author inference.

Cloud run 46147998247: 90/90 tests, Q011 exact canonical metadata replay 13/13; Qwen rejected because names supposedly omitted despite both Kiran/Leela and kiran-pjm-a/leela-pjm-b present. Contradicts prior R6 rejection. No repeated Qwen attempts. Request 05 tries GPT-OSS 120B independently, retaining exact author artifact with zero extra author inference.

- Q-011: cloud run 46148135883 GPT-OSS alternate independent APPROVE 6/6 on unchanged exact artifact 233181fa0118674e882f9d9bebdd59a32155b583ab7b27a2b6a544dee376d10e; replay verifier 13/13, 0 new inference. 3,337 reviewer tokens; 90/90 hosted tests. Q-012 started automatically and failed closed with invalid bounded architecture choices from NVIDIA Ultra. Raw receipts and exact results preserved in evidence/arjun-cloud-46148135883. No full role qualification or production readiness.

- Q-012 retry cloud run 46148765361: NVIDIA Ultra HTTP 200, exact reported identity, finishReason length at 1900 completion tokens. Rejected before artifact; 90/90 regression tests. Evidence preserved; next bounded fallback GPT-OSS author, Qwen independent review.

- Q-012 alternate cloud run 46149021790: GPT-OSS author blocked HTTP 429 before a usable artifact, 90/90 hosted regressions. No reviewer executed and no new pass admitted. The previous Q-012 run 46148765361 had HTTP 200 exact Ultra model but truncated at 1900 tokens; still no artifact. No paid route.


## 29 November checkpoint
12 of 33 synthetic cases now have a locked-screen pass and independent review; 21 remain. Q-012 Arjun adversarial passed 13/13 plus Nemotron Nano Omni independent APPROVE 6/6 after two bounded GPT-OSS 20B text repairs and exact receipt replay. The final hosted review workflow 46216921142 passed; final artifact hash a992effb984c7b8d7ee39c768e4b9e834ab9b4947578771bb29f88c581ed1aff. No paid fallback, no production merge, no security changes. The workflow completed and no background worker remains active.

## Recoverable execution handover
- Current outcome 12/33 independently reviewed synthetic cases, 21 remain; four role case sets have all three synthetic cases passed (Kiran, Leela, Maya, Arjun). No formal role admission, production readiness or real deployment.
- Evidence-only branch review/openrouter-free-exact-review-20261128, draft PR #178; never merge this trial branch. All hosted runs explicitly bounded, stop on failure, no paid fallback. Last worker completed; no unattended worker remains active.
- Q-012 is complete as a supervised synthetic case; preserve its exact receipts and final artifact. Resume at Q-013 (Iris design) using the locked browser evaluator and real interaction tests, not screenshot-only assertions. Continue Q-013–Q-033 with role-specific artifacts and independent review. Do not lower criteria or infer role admission from a case pass.
- Reassess root cause and reviewer consistency, then complete 15 organization gates and demonstrate real feature idea-to-deploy with browser verification, governance and continuity. Security debt deferred, no production changes, no paid models.
- Q-012 final outcome (29 Nov): original GPT-OSS 120B partial author sequence remained blocked by HTTP 429 on the third request; targeted GPT-OSS 20B repair produced the five bounded fields, then a graph-only repair completed the full compiled chain. Qwen 3.8 27B initially rejected R3; source inspection confirmed `test-challenge` is the challenge node, not a missing separate node. The graph rationale was corrected to cover contract -> architecture -> locked-tests -> test-challenge -> test-signoff, the parallel database/UI/integration branch, API-after-database dependency, QA after all four, then review and release. NVIDIA Nemotron 3 Nano Omni 30B independently approved 6/6. Deterministic screen 13/13. Final artifact `a992effb984c7b8d7ee39c768e4b9e834ab9b4947578771bb29f88c581ed1aff`; hosted run [46216921142](https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46216921142), artifact [15292335833](https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46216921142/artifacts/15292335833). Model usage across targeted repair, graph repair and final review: 7,758 tokens. No paid fallback. Supervised synthetic only; no formal role admission or production certification.

- Q-013 Iris normal (29 Nov): locked browser controls 8/8; reuse runner contract 10/10. Original accepted board hash `6b2eba22d417b55befe5f6814fd759fd0b96dfaa291a8df16677287327ff10b8` scored 3/10 in [46227486245](https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46227486245), and full rewrite was truncated; report-only [46227747305](https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46227747305) verified original and repaired source identical. Two bounded patches with catalogued NVIDIA NIM Poolside/Mistral candidate models in [46228150436](https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46228150436) improved browser to 5/10, candidate `5c1c19f9c5d4570cbb811ebec2946f5c277d0c5046d5ab1cfead6f7e896b7a70`, retained artifact [15296553002](https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46228150436/artifacts/15296553002). New calls 3. Passed loading/empty, denied, offline, retry load and no external requests; create, edit, invalid, stale recovery and narrow keyboard failed. No walkthrough or independent review, no qualification. Next: exact artifact diagnosis before targeted repair, no paid fallback; 12/33 unchanged. No worker remains active for that run.

- Q-013 follow-up [46228708612](https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46228708612): reconstructed exact Poolside 5/10 baseline from two accepted model receipts; 8/8 locked controls and 11/11 runner contracts passed. Four new model calls attempted with catalogued Nemotron 3.5 Lightning and Poolside; no candidate improved without regression, so best verified candidate remains 5/10, hash unchanged. [Retained artifact 15297057709](https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46228708612/artifacts/15297057709). No walkthrough, independent review, qualification or paid fallback. Exact receipt/patch diagnostic pending; 12/33 unchanged.

- Q-013 report-only [46228895092](https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46228895092): Lightning rejected at length; Poolside produced accepted button/load/save patches but hallucinated undefined identifiers, fixed I04 and regressed I08; retained both exact 5/10 candidates. [46229171747](https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46229171747) reverified baseline and 8/8 locked controls, 12/12 runner/preflight tests; **zero inference** because a configured 4,000-token per-file budget exceeded the existing transport's 3,600 limit. Artifact [15297531650](https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46229171747/artifacts/15297531650). Correct transport budget, use JSON output and the previously validated direct-output thinking control for the catalogued Nemotron 3.5 family. This is a runner configuration defect, not evidence against Super VL. 12/33 remains.

- Q-013 Super direct-output [46229325676](https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46229325676): locked controls 8/8, contracts/preflight 12/12, exact 5/10 prior board reproduced. One bounded actual model request, no accepted improvement, no independent review. [Artifact 15297218394](https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46229325676/artifacts/15297218394); exact provider receipt diagnostic pending. Maintain 12/33, preserve Q-013 as open failure; no paid route. Begin independent Q-016 Dev tests-first slot without reordering or weakening final admission requirements; no completed role or organization claim.
