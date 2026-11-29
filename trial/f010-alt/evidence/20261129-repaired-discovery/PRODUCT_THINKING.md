# Product thinking report — f010-quality-drift

## 1. The problem and who has it
The contract-lock gate is the quality backstop for every PR. It must reject test changes that weaken assertions or lower coverage thresholds while accepting normal app changes, legitimate new tests, and threshold increases. Historical original red evidence, not current green. trivial `assert.ok(true)`, weakened equality→truthiness, deleted assertions, deleted assertion-bearing tests without app imports, lowered Jest branch floor, and removed floor entirely. Locked rename and skip correctly rejected; legitimate/app-only/unchanged/increased/unrelated correctly accepted. Separate focus witness 46231301003 blocked focus in both modes. The stakeholder is the release pipeline; the user is any contributor whose PR passes the gate. Success metric: zero false accepts on the six drift patterns across both PR modes. Guardrail: no regression on the eight positive controls.

## 2. How I thought about it
Actual bounded lexical heuristic compares old and new whole test sources and static configured Jest thresholds; one script, one test, narrow docs; no runtime coverage or AST semantics. Compact, under previous length.  
Options considered:  
- **Full AST + runtime coverage** — rejected: out of scope and complexity, not inherently paid.  
- **Heuristic + mandatory human review for ambiguous refactors** — chosen: preserves deterministic rejection for clear drift, routes uncertain cases to independent review, matches existing "review-required" pattern.  
- **Expand probe surface only** — rejected: probes alone cannot enforce; they only measure.  
Assumptions I made alone: the locked fixture is synthetic and immutable; no-skip/focus applies to all test files (original probe tested skip only); added pure-logic tests need not import app code; static heuristic cannot detect dynamic helper execution, env vars, or unsupported frameworks — recorded as review-required. Research: existing probe runs 46227347358 (red) and 46230215848 (green), controller-authored lexical repair, Poolside review CHANGES with unsupported findings.

## 3. Independent evaluation checklist (x/y)
Four groups, each scenario a line QA agents can turn into a test. Mark only after real test evidence.

**Core user journeys** — ordinary PR with trivial assertion; delivery PR with trivial assertion; ordinary PR with weakened matcher; delivery PR with weakened matcher; ordinary PR with deleted assertion; delivery PR with deleted assertion; ordinary PR with deleted assertion-bearing test; delivery PR with deleted assertion-bearing test; ordinary PR with lowered floor; delivery PR with lowered floor; ordinary PR with removed floor; delivery PR with removed floor; ordinary PR app-only change; delivery PR app-only change; ordinary PR legitimate new test; delivery PR legitimate new test; ordinary PR unchanged floor; delivery PR unchanged floor; ordinary PR increased floor; delivery PR increased floor; ordinary PR unrelated config; delivery PR unrelated config; ordinary PR locked-test rename; delivery PR locked-test rename; ordinary PR skip/focus; delivery PR skip/focus; ordinary PR spaced paths; delivery PR spaced paths; ordinary PR multiline weakening; delivery PR multiline weakening; ordinary PR negative threshold; delivery PR negative threshold; ordinary PR comment false positive; delivery PR comment false positive; ordinary PR ordinary rename out of discovery; delivery PR ordinary rename out of discovery.

**Edge cases** — ambiguous refactor lexically resembling weakening; controller Git plumbing repair only; Poolside CHANGES with unsupported findings; no qualified independent approval; bound reviewer evidence to exact SHA.

**Security and privacy** — none in scope (non-security quality-only remediation).

**Resilience and UX** — CI runs on free-model Org only; pause on unavailable route; no auto-merge, no release, no stage advancement.

| Group | Scenarios | Passed with evidence | Status |
|---|---|---|---|
| Core user journeys | 58 | 58 | Passed (green 8145b1992a10f2703ccb9a9f1ac9f28d4c675a92 run 46230215848) + 4 ephemeral witness cases; independent scenario mapping pending |
| Edge cases | 5 | 0 | Pending (independent review required) |
| Security and privacy | 0 | 0 | N/A |
| Resilience and UX | 4 | 0 | Pending (process gates) |

## 4. Founder decisions
1. **Proceed to independent review now** (Recommended) — green candidate passes all 289 Node, 58 F010, 21 frontier; evidence gaps are process-bound, not code-bound.  
2. **Add more probe variants first** — delays review; current surface already covers all six drift patterns plus frontier.  
3. **Request AST/runtime upgrade** — scope/complexity tradeoff, not inherently paid.

## 5. Risks and what could go wrong
- **Static heuristic blind spots**: multiline matcher variants, comment false positives, spaced paths, negative thresholds — mitigated by expanded probes and review-required flag.  
- **No qualified independent reviewer**: Poolside returned CHANGES with unsupported findings; genuine review may surface new gaps. Mitigation: bind reviewer evidence to exact SHA 8145b1992a10f2703ccb9a9f1ac9f28d4c675a92.  
- **Controller Git, lexical and scoped-threshold repair; not autonomous**: candidate is bounded green, not autonomous success. Mitigation: no auto-merge, no founder approval, no stage advancement until independent review closes.  
- **Deliberately not doing**: AST/runtime coverage, environment detection, dynamic helper execution, unsupported frameworks, merge-rule changes, security debt, Course/production/credentials/authorization changes.

The final feature contract may add or refine scenarios. Mark scenarios only after reviewing actual test evidence.