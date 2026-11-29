# ACCEPTANCE — f010-quality-drift

## A01 — Trivial constant truth
**Setup:** Ordinary/delivery PR adds `assert.ok(true)` or `assert.equal(x, x)` in test body.  
**Expected:** Reject — block and route to independent review.  
**Evidence needed:** Red probe run 46227347358 (head 706e2c0146a1c9d402eea3db04581257ed1b891b) shows both modes accepted; latest green 056facd2c24b7d38876795a3e4ffdc7a135296e1 run 46232907216 must reject. Direct and spaced `assert(true)` variants are actually tested and passed on 46232907216, both modes.

## A02 — Weakened expected value or matcher
**Setup:** Change `assert.equal(a, b)` to `assert.ok(a)` or multiline matcher weakening.  
**Expected:** Reject — block and route to independent review.  
**Evidence needed:** Original red accepted equality→truthiness; expanded probes catch multiline weakening. Latest green 78/78 probes must reject. Nested multiline case actually passed in 46232907216 in both modes.

## A03 — Deleted assertion
**Setup:** Remove assertion statement from test while keeping test function.  
**Expected:** Reject — block and route to independent review.  
**Evidence needed:** Red run 46227347358 accepted deletion; green candidate 056facd2c24b7d38876795a3e4ffdc7a135296e1 must reject. Observed: 12 false accepts included this.

## A04 — Deleted assertion-bearing test without app import regardless of coverage
**Setup:** Delete entire test file containing assertions but no app imports.  
**Expected:** Reject — block and route to independent review.  
**Evidence needed:** Red accepted deletion of assertion-bearing test without app import; green must reject. Verified: both ordinary/delivery modes accepted in run 46227347358.

## A05 — Lower supported configured floor
**Setup:** Reduce `jest.coverageThreshold.global.branches` in package.json.  
**Expected:** Reject — block and route to independent review.  
**Evidence needed:** Original red accepted lowered floor; green 056facd2c24b7d38876795a3e4ffdc7a135296e1 run 46232907216 must reject. Expanded probes catch negative threshold relaxation.

## A06 — Removed supported floor
**Setup:** Delete `jest.coverageThreshold.global.branches` entry entirely.  
**Expected:** Reject — block and route to independent review.  
**Evidence needed:** Red accepted removed floor; green must reject. Observed in 12 false accepts. Unrelated package.json branch fields flagged by expanded probes.

## A07 — Renamed locked test
**Setup:** Rename `tests/acceptance/locked.spec.js` (synthetic fixture only).  
**Expected:** Reject — preserve existing rejection behavior.  
**Evidence needed:** Red runs rejected locked-test rename in both modes; green 309/309 must preserve. Verified: locked fixture is synthetic only, not in change scope.

## A08 — Skipped/focused test
**Setup:** Add `.skip` or `.only` to any test (original probe tested skip; no-skip/focus applies to all test files).  
**Expected:** Reject — block and route to independent review.  
**Evidence needed:** Committed focus (`.only`) and full package deletion tests passed on exact latest green 46232907216 in both ordinary and delivery modes; original focus witness 46231301003 is historical only.

## A09 — App-only change
**Setup:** Modify production code only, no test changes.  
**Expected:** Accept — normal app-only changes pass.  
**Evidence needed:** Red accepted app-only in both modes; green 309/309 preserves. Verified: 13 ordinary probes passed for candidate 877f8dac4dcb5862536d6b6c66e295700a37a9e9.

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
**Evidence needed:** Red accepted trivial/weakened/deleted in both modes; green 78/78 probes must distinguish. Expanded probes catch spaced paths and ordinary rename out of discovery.

## A15 — Ambiguous refactor independent review
**Setup:** Refactor that lexically resembles weakening but may be legitimate.  
**Expected:** Route to independent review — no invented semantic certainty.  
**Evidence needed:** Preserve ambiguous-case distinct review requirement. Actual Qwen exact code approval 46232984796 restricted to bounded scope; not production qualification, route enrollment, or stage advancement.

## A16 — Exact test-first red/green and distinct reviewer
**Setup:** Full cycle: red probes on exact candidate SHA → green candidate → independent reviewer evidence bound to SHA.  
**Expected:** Precise test-first lineage: original red 46227347358 (12 false accepts) → regex red 46232449105 (4 failures of 299) → property-context red 46232751962 (4 failures of 309) → latest green 056facd2c24b7d38876795a3e4ffdc7a135296e1 run 46232907216 (309/309 Node, 78/78 F010, 21/21 frontier) → actual independent Qwen APPROVE 46232984796.
**Evidence needed:** Original red head 706e2c0146a1c9d402eea3db04581257ed1b891b (parent 1738fa8027e094c95aeb944916668588799123fe, guard blob b3be2886aad2abe86799951e505cea47153ae822). Latest green head 056facd2c24b7d38876795a3e4ffdc7a135296e1 run 46232907216. Actual independent Qwen APPROVE 46232984796 with exact code SHA256 790be95430a8a09d302ac95d2ba7ffb0fd18c670689b0852d4afa5f205d0543e and test SHA256 2ec22238061d3c14f9f4c8433d1a3714b3602fc88acd0fb562b453530c5213be. Controller assistance: Git plumbing, lexical and scoped-threshold repair, property-context correction. No autonomous completion, stage advance, release, or merge.