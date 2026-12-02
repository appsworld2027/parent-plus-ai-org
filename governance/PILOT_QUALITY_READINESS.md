# W5 — Product quality and pilot readiness evidence (2026-12-02)

Baseline: AI Org `297880fe2be349a796c1a1fa76f89e58fda77e75`, Issue #82 checkpoint #7344037676.
Sources: founder's One Goal and Master PRD/11-Agent Intelligence Standard, QUALITY_FIRST_DELIVERY.md, AGENTS.md, PARENT_PLUS_SYNTHETIC_PILOT.json, SYNTHETIC_PILOTS.json, pilot runner and workflow. This is a code and offline test assessment, not a completed live feature pilot. 

## Authorized feature (unchanged)
Parent Plus public synthetic-only parent-side unread inbox. Registered product repository `appsworld2027/Parent-plus-`, base `MM/development`, pilot branch `pilot/parent-inbox-unread-20261201`, exact approved diagnostic baseline `836e32660ba33c8431d5227cc39436a12dc67005`. Full mode additionally requires the registered current pilot tip. Owner-only workflow dispatch on AI Org main; existing exact confirmation; exact Kilo Nemotron builder and distinct-family ERNIE reviewer; no production/customer/child data, real database, credentials, migrations, deployment, releases or worker-side GitHub writes. Do not substitute separately eligible generic qualification models for these exact pilot roles.

## Product contract and verification matrix
- MS-20 / SC-026: aggregate unread across active child/academy links, one row per active link (including zero unread); Home does not mount other threads or mark read.
- MS-21 / SC-026: Home calls list_message_inbox only; mark_family_thread_read cannot fire simply because Home mounts.
- MS-22 / SC-027: explicit Open mounts selected thread only; Close unmounts and refreshes summary.
- MS-23 / SC-028: separate same-looking child/academy rows; ended links expose no parent message content or open action.
- MS-24 / SC-029–030: distinguish loading, error, retry, genuinely empty and zero-unread actionable rows; meaningful screen-reader labels; no false zero.
- Preserve existing send/block/report, role-based server filtering and all prior acceptance; no new tables, migrations, direct reads, external notifications, push, email or SMS. Design review must cover responsive states and copy. Integration review must cover stale asynchronous responses, retries and close/reopen.
- Tests: baseline unit/component/browser/build/document gates; immutable tests and contract with expected missing-component RED; independently challenged acceptance tests; actual post-build JSON, web/Android exports, browser and document gates; scoped repair only when demonstrated code gate failure; review exact bytes and final patch. Founder test on an authorized preview is distinct and not executed.

## Twelve-stage lifecycle audit
| Stage | Existing implementation | Launch evidence still required |
|---|---|---|
| Founder requirement | Scoped owner-confirmed feature registry | Real founder intake/version decision proof |
| Discovery | Maya four document edits with exact anchors, synthetic context | Complete live PRD, outcomes and exceptions, source evidence |
| Product documentation | MS-20..24; scenario CSV, founder test row, decision record | Independent completeness assessment; this fixture is not generic complex-PRD proof |
| Design | Iris role-scoped design review | Executed accessible responsive UX and usability evidence |
| Architecture | Tara/Ravi invariants and Arjun plan | Executed handover, explicit alternatives/invariants and rollback rationale |
| Planning | Arjun plan; prior artifact hashes | Live Kiran/Leela concurrent scheduling and dependency proof missing |
| Engineering | Dev writes allowlisted code, locked tests | Successful live scoped feature diff; no write activated here |
| Independent review | Quinn test challenge/QA, Rex distinct-family review, Arjun signoff; exact verdict protocol | Genuine independent reviewer availability and audited report |
| Correction | One bounded, code-only repair | Verified live fault/progress and recovery; no unapproved extra pilot rounds |
| Release readiness | Controller-apply patch only | Sam release manifest, rollback, exact approved preview; no real deployment allowed by registry |
| Founder testing | Row 105 instructions only | Actual authorized preview, three-step demo, founder outcome |
| Learning | Journal/events and hashed artifacts | Durable cross-session all-role recovery/learning proof |

The supervised pilot invokes eight distinct organizational roles when all stages succeed; Kiran, Leela and Sam are absent. A passing supervised controller-apply result is not proof of the full 11-role autonomous lifecycle or founder readiness. The new evidence explicitly distinguishes these outcomes.

## Before/after restriction and evidence register
| ID | Location | Previous behavior / purpose | Classification and replacement | Verification / limitation |
|---|---|---|---|---|
| W5-R01 | parent-plus-synthetic-pilot.yml checkout | Mutable `ref: main` could drift from dispatched revision | Unnecessary ambiguity; exact dispatched SHA, runner checks checkout/run/attempt | Offline contract test; no live dispatch |
| W5-R02 | updateScenarios | First substring ID in any test file accepted, duplicates possible | Unnecessary evidence ambiguity; exact passing locked target test file, unique boundary-matched title and row, report success | Positive plus duplicate, mismatch, skip, substring and failed-report controls |
| W5-R03 | postTestSuite/updateScenarios | Report can be stale, fixed Dec 1 PASS date, no matter which run | Fresh report each suite, actual UTC date, exact run/attempt and report SHA, retain raw JSON, no invented commit SHA | Offline tests; actual new product run outstanding |
| W5-R04 | independentReview/patch | Only acceptance/test locks prior to reviews, changed files not all bound; generated patch string trimmed | All reviewed file hashes and paths bound, review observes authorized changed source/docs, final index verified; binary raw patch preserved | Offline gate contract + stage-lock mutation controls |
| W5-R05 | PILOT_EVIDENCE | Partial supervised role coverage and catalogue-price check could be confused with launch/billing proof | Explicit observed/unobserved roles, full autonomy/preview/launch false; actual billing unverified | Offline positive/negative evidence test |
| W5-R06 | pilot runner/session | 64 KiB adapter prompt boundary, fixed per-stage completion limits/tokens, per-role rounds; discovery excerpts capped and fixed anchors | Mix of provider/transport and narrow pilot authorization; retain fail-closed behavior, never quietly truncate. Generic W3/W4 progressive retrieval/checkpoint work must not expand pilot authorization | Live complete-deliverable partition/resume not proven inside this pilot |
| W5-R07 | registry execution policy | Max 80 requests, max 8 rounds per role, max 1 repair, no retries | Legitimate authorized pilot guard; unchanged. Broader progress-based continuation requires separate authenticated evidence and authorization | No relaxed limits |
| W5-R08 | controller-apply boundary | No product repo worker token; no deployment or release | Legitimate safeguard retained; W3 must independently validate controlled writes/recovery; Sam release and preview remain blocked | No product repository write performed |

## Verification and disposition

Run `node --test tests/parent-plus-synthetic-pilot.test.mjs` at exact integrated revision; focused baseline 16 plus four new tests passed locally (20 total). Production access, paid inference, live pilot and preview were not performed.

Next authorized sequence: complete genuine admissions and controlled live runtime/recovery gates through W1–W4; verify current registered product branch and baseline, exact free route and distinct-family verification, then one authorized diagnostic if needed (never treating it as feature implementation), followed by owner-confirmed full pilot only when prerequisites clear. Verify exact CI/result artifacts independently, review and apply only the authorized patch via controller and required PR checks. A separately authorized preview/release and genuine founder test must complete before founder-ready status. Do not repeatedly dispatch a rate-limited model.

**W5 verdict: offline engineering uplift complete for this patch; full autonomous product delivery and founder readiness NO-GO.**
