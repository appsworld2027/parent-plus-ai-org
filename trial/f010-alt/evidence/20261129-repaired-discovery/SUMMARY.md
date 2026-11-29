# SUMMARY — f010-quality-drift

## Problem
A deterministic probe against integrated candidate `1738fa8027e094c95aeb944916668588799123fe` accepted an ordinary test change containing a trivially true assertion (`assert.ok(true)`) and a reduced branch-coverage threshold. Positive controls correctly accepted normal application code and rejected skipped tests and locked-suite drift.

## User
Actual users: contributors and delivery automation; reviewers/founder stakeholders. Maya is role owner, not user.

## Current Exact Evidence
**Original red probe** (run 46227347358): tested head `706e2c0146a1c9d402eea3db04581257ed1b891b` (parent `1738fa8027e094c95aeb944916668588799123fe`, guard blob `b3be2886aad2abe86799951e505cea47153ae822`). 26 diagnostic cases, 14 expected outcomes, 12 false accepts across both ordinary and delivery modes: trivial `assert.ok(true)`, weakened equality→truthiness, deleted assertion, deleted assertion-bearing test without app import, lowered Jest branch floor, removed floor. Locked-test rename and skip rejected in both modes; normal app-only, legitimate added test, unchanged/increased floor, unrelated config accepted.

**Current green candidate**: `8145b1992a10f2703ccb9a9f1ac9f28d4c675a92` (run 46230215848) passed 289/289 Node tests, 58/58 F010 probes, 21/21 frontier checks. Controller authored bounded lexical and scoped threshold repair. Expanded probes catch direct `assert(true)`, multiline matcher weakening, ordinary test rename out of discovery, unrelated package.json branch fields, negative threshold relaxation, comment false positives, spaced paths.

## Goal
Assertion weakening/deletion and supported lowered/removed coverage thresholds cannot silently pass. Preserve normal app-only changes, added legitimate pure-logic tests, unchanged/increased thresholds, no-skip/focus and locked-test controls; cover ordinary and delivery PRs, changed/deleted/renamed paths, unrelated config, and explicit limitations of static heuristics.

## Measurable Guardrail
Test-first red/green evidence with independent reviewer evidence bound to the exact candidate SHA. No auto-merge, no release, no stage advancement.

## Scope / Non-Scope
**Scope**: `scripts/contract-lock.mjs`, `tests/contract-lock.test.mjs`, narrowly relevant docs.  
**Non-scope**: Course, production, credentials, authorization, merge rules, security debt. Static heuristic does not detect AST, runtime coverage, environment variables, dynamic helper execution, or unsupported frameworks — recorded as review-required.

## Tested Outcomes (Separated from Future Qualification)
- Red: 12 false accepts across 6 quality-drift patterns in both PR modes.
- Green: 289/289 Node, 58/58 F010, 21/21 frontier — all original false-accept patterns now rejected; positive controls preserved.
- Locked fixture `tests/acceptance/locked.spec.js` is synthetic only, not in change scope.
- No skip/focus applies to all tests; original probe tested skip only; separate exact-source focus witness 46231301003 (80/80) blocked both modes.
- Added legitimate pure-logic tests need not import app code.

## Remaining Review
Poolside review returned CHANGES with unsupported/contradictory findings; no qualified independent approval. Next step: genuine independent review resolving evidence gaps. Ambiguous refactors require independent review — no invented semantic certainty. Controller authored Git plumbing, lexical and scoped threshold repair; remains bounded green, not autonomous.