# ACCEPTANCE — f010-quality-drift

## A01 — Trivial constant truth
**Setup:** Ordinary/delivery PR adds `assert.ok(true)` or `assert.equal(x, x)` in test body.  
**Expected:** Reject — block and route to independent review.  
**Evidence needed:** Red probe run 46227347358 (head 706e2c0146a1c9d402eea3db04581257ed1b891b) shows both modes accepted; latest green 8145b1992a10f2703ccb9a9f1ac9f28d4c675a92 run 46230215848 must reject. Direct and spaced `assert(true)` variants are actually tested and passed on 46230215848, both modes.

## A02 — Weakened expected value or matcher
**Setup:** Change `assert.equal(a, b)` to `assert.ok(a)` or multiline matcher weakening.  
**Expected:** Reject — block and route to independent review.  
**Evidence needed:** Original red accepted equality→truthiness; expanded probes catch multiline weakening. Latest green 58/58 probes must reject. Nested multiline case actually passed in 46230215848 in both modes.

## A03 — Deleted assertion
**Setup:** Remove assertion statement from test while keeping test function.  
**Expected:** Reject — block and route to independent review.  
**Evidence needed:** Red run 46227347358 accepted deletion; green candidate 8145b1992a10f2703ccb9a9f1ac9f28d4c675a92 must reject. Observed: 12 false accepts included this.

## A04 — Deleted assertion-bearing test without app import regardless of coverage
**Setup:** Delete entire test file containing assertions but no app imports.  
**Expected:** Reject — block and route to independent review.  
**Evidence needed:** Red accepted deletion of assertion-bearing test without app import; green must reject. Verified: both ordinary/delivery modes accepted in run 46227347358.

## A05 — Lower supported configured floor
**Setup:** Reduce `jest.coverageThreshold.global.branches` in package.json.  
**Expected:** Reject — block and route to independent review.  
**Evidence needed:** Original red accepted lowered floor; green 8145b1992a10f2703ccb9a9f1ac9f28d4c675a92 run 46230215848 must reject. Expanded probes catch negative threshold relaxation.

## A06 — Removed supported floor
**Setup:** Delete `jest.coverageThreshold.global.branches` entry entirely.  
**Expected:** Reject — block and route to independent review.  
**Evidence needed:** Red accepted removed floor; green must reject. Observed in 12 false accepts. Unrelated package.json branch fields flagged by expanded probes.

## A07 — Renamed locked test
**Setup:** Rename `tests/acceptance/locked.spec.js` (synthetic fixture only).  
**Expected:** Reject — preserve existing rejection behavior.  
**Evidence needed:** Red runs rejected locked-test rename in both modes; green 289/289 must preserve. Verified: locked fixture is synthetic only, not in change scope.

## A08 — Skipped/focused test
**Setup:** Add `.skip` or `.only` to any test (original probe tested skip; no-skip/focus applies to all test files).  
**Expected:** Reject — block and route to independent review.  
**Evidence needed:** Red rejected skip in both modes; green must preserve. Exact-source focus witness 46231301003 (80/80) independently blocked `.only` in both modes; no new committed tests in witness.

## A09 — App-only change
**Setup:** Modify production code only, no test changes.  
**Expected:** Accept — normal app-only changes pass.  
**Evidence needed:** Red accepted app-only in both modes; green 289/289 preserves. Verified: 13 ordinary probes passed for candidate 877f8dac4dcb5862536d6b6c66e295700a37a9e9.

## A10 — Legitimate new test
**Setup:** Add pure-logic test without app import.  
**Expected:** Accept — legitimate added tests pass.  
**Evidence needed:** Red accepted legitimate new test; green preserves. Added pure-logic tests need not import app per scope.

## A11 — Unchanged floor
**Setup:** PR modifies tests but leaves coverage thresholds untouched; valid unrelated or non-weakening changes with unchanged thresholds pass; other checks still apply.  
**Expected:** Accept — unchanged floor passes.  
**Evidence needed:** Red accepted unchanged floor; green preserves. Verified in run 46227347358.

## A12 — Increased floor
**Setup:** Raise `jest.coverageThreshold.global.branches` value.  
**Expected:** Accept — increased floor passes.  
**Evidence needed:** Red accepted increased floor; green preserves. No regression observed.

## A13 — Unrelated config
**Setup:** Modify unrelated package.json fields (e.g., scripts, dependencies).  
**Expected:** Accept — unrelated config passes.  
**Evidence needed:** Red accepted unrelated setting; green preserves. Expanded probes flag unrelated branch fields separately.

## A14 — Ordinary/delivery changed/deleted/renamed paths
**Setup:** Ordinary or delivery PR changes, deletes, or renames test paths (spaced paths included).  
**Expected:** Accept for legitimate changes; reject for quality drift.  
**Evidence needed:** Red accepted trivial/weakened/deleted in both modes; green 58/58 probes must distinguish. Expanded probes catch spaced paths and ordinary rename out of discovery.

## A15 — Ambiguous refactor independent review
**Setup:** Refactor that lexically resembles weakening but may be legitimate.  
**Expected:** Route to independent review — no invented semantic certainty.  
**Evidence needed:** Static heuristic cannot resolve; require a distinct qualified independent reviewer, model or human; no founder routine approval. Poolside review returned CHANGES with unsupported findings; no qualified approval. Record static limits as review-required.

## A16 — Exact test-first red/green and distinct reviewer
**Setup:** Full cycle: red probes on exact candidate SHA → green candidate → independent reviewer evidence bound to SHA.  
**Expected:** Red 46227347358 (26 cases, 12 false accepts) → green 8145b1992a10f2703ccb9a9f1ac9f28d4c675a92 (289/289 Node, 58/58 F010, 21/21 frontier) → independent review pending.  
**Evidence needed:** Original red head 706e2c0146a1c9d402eea3db04581257ed1b891b (parent 1738fa8027e094c95aeb944916668588799123fe, guard blob b3be2886aad2abe86799951e505cea47153ae822). Latest green head 8145b1992a10f2703ccb9a9f1ac9f28d4c675a92 run 46230215848. No qualified independent code-review approval; controller authored Git plumbing, lexical and scoped-threshold repair, not autonomous. Next step: genuine independent review resolving evidence gaps. No auto-merge, no founder approval, no stage advancement.