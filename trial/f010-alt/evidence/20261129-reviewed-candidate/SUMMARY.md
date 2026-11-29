# SUMMARY — f010-quality-drift

## Problem
A deterministic probe against integrated candidate `1738fa8027e094c95aeb944916668588799123fe` accepted an ordinary test change containing a trivially true assertion (`assert.ok(true)`) and a reduced branch-coverage threshold. Positive controls correctly accepted normal application code and rejected skipped tests and locked-suite drift.

## User
Actual users: contributors and delivery automation; reviewers/founder stakeholders. Maya is role owner, not user.

## Current Exact Evidence
**Original red probe** (run 46227347358): tested head `706e2c0146a1c9d402eea3db04581257ed1b891b` (parent `1738fa8027e094c95aeb944916668588799123fe`, guard blob `b3be2886aad2abe86799951e505cea47153ae822`). 26 diagnostic cases, 14 expected outcomes, 12 false accepts across both ordinary and delivery modes: trivial `assert.ok(true)`, weakened equality→truthiness, deleted assertion, deleted assertion-bearing test without app import, lowered Jest branch floor, removed floor. Locked-test rename and skip rejected in both modes; normal app-only, legitimate added test, unchanged/increased floor, unrelated config accepted.

**Current green candidate**: `056facd2c24b7d38876795a3e4ffdc7a135296e1` (run 46232907216) passed 309/309 Node tests, 78/78 F010 probes, 21/21 frontier checks. Includes new regex division (46232449105) and property-context (46232751962) regression tests. Kilo authored verified one-line regex patch; controller authored Git plumbing, lexical and scoped-threshold repair, property-context correction. Not a comprehensive parser.

## Goal
Assertion weakening/deletion and supported lowered/removed coverage thresholds cannot silently pass. Preserve normal app-only changes, added legitimate pure-logic tests, unchanged/increased thresholds, no-skip/focus and locked-test controls; cover ordinary and delivery PRs, changed/deleted/renamed paths, unrelated config, and explicit limitations of static heuristics.

## Measurable Guardrail
Test-first red/green evidence with independent reviewer evidence bound to the exact candidate SHA. No auto-merge, no release, no stage advancement.

## Scope / Non-Scope
**Scope**: `scripts/contract-lock.mjs`, `tests/contract-lock.test.mjs`, narrowly relevant docs.  
**Non-scope**: Course, production, credentials, authorization, merge rules, security debt. Static heuristic does not detect AST, runtime coverage, environment variables, dynamic helper execution, or unsupported frameworks — recorded as review-required.

## Tested Outcomes (Separated from Future Qualification)
- Red: 12 false accepts across 6 quality-drift patterns in both PR modes.
- Green: 309/309 Node, 78/78 F010, 21/21 frontier — all original false-accept patterns now rejected; positive controls preserved.
- Locked fixture `tests/acceptance/locked.spec.js` is synthetic only, not in change scope.
- Focus (`.only`) and full package deletion now committed and tested on exact green 46232907216 in both modes; original witness 46231301003 is historical.
- Added legitimate pure-logic tests need not import app code.

## Remaining Review
Actual independent Qwen APPROVE in 46232984796 against exact current SHA; one genuine previous Qwen finding (regex threshold) verified and fixed, one false finding (negative-threshold interpretation) rejected. Still require independent document review and route integration; no autonomy claim.