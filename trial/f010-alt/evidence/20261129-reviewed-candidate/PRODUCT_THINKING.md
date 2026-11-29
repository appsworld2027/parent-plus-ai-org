# Product thinking report — f010-quality-drift

## 1. The problem and who has it
The contract-lock gate is the quality backstop for every PR. It must reject test changes that weaken assertions or lower coverage thresholds while accepting normal app changes, legitimate new tests, and threshold increases. Historical original red (46227347358) accepted six mutation patterns across both PR modes; current green (056facd2c24b7d38876795a3e4ffdc7a135296e1, run 46232907216) rejects all six. Focus (`.only`) and full package deletion verified on current SHA. Stakeholder: release pipeline; user: any contributor. Success metric: zero false accepts on six drift patterns. Guardrail: no regression on eight positive controls.

## 2. How I thought about it
Actual bounded lexical heuristic compares old and new whole test sources and static configured Jest thresholds; one script, one test, narrow docs; no runtime coverage or AST semantics. Compact, under previous length.  
Options considered:  
- **Full AST + runtime coverage** — rejected: out of scope and complexity, not inherently paid.  
- **Heuristic + mandatory human review for ambiguous refactors** — chosen: preserves deterministic rejection for clear drift, routes uncertain cases to independent review, matches existing "review-required" pattern.  
- **Expand probe surface only** — rejected: probes alone cannot enforce; they only measure.  
Assumptions: locked fixture synthetic/immutable; no-skip/focus applies to all test files (original probe tested skip only); added pure-logic tests need not import app code; static heuristic cannot detect dynamic helper execution, env vars, or unsupported frameworks — recorded as review-required. Research: original red 46227347358, current green 46232907216, controller-authored lexical repair, Qwen code APPROVE 46232984796, Poolside CHANGES with unsupported findings.

## 3. Independent evaluation checklist (x/y)
Four groups, each scenario a line QA agents can turn into a test. Mark only after real test evidence.

**Core user journeys** — ordinary PR with trivial assertion; delivery PR with trivial assertion; ordinary PR with weakened matcher; delivery PR with weakened matcher; ordinary PR with deleted assertion; delivery PR with deleted assertion; ordinary PR with deleted assertion-bearing test; delivery PR with deleted assertion-bearing test; ordinary PR with lowered floor; delivery PR with lowered floor; ordinary PR with removed floor; delivery PR with removed floor; ordinary PR app-only change; delivery PR app-only change; ordinary PR legitimate new test; delivery PR legitimate new test; ordinary PR unchanged floor; delivery PR unchanged floor; ordinary PR increased floor; delivery PR increased floor; ordinary PR unrelated config; delivery PR unrelated config; ordinary PR locked-test rename; delivery PR locked-test rename; ordinary PR skip/focus; delivery PR skip/focus; ordinary PR spaced paths; delivery PR spaced paths; ordinary PR multiline weakening; delivery PR multiline weakening; ordinary PR negative threshold; delivery PR negative threshold; ordinary PR comment false positive; delivery PR comment false positive; ordinary PR ordinary rename out of discovery; delivery PR ordinary rename out of discovery.

**Edge cases** — ambiguous refactor lexically resembling weakening requires independent review; bounded lexical heuristic limit acknowledged. Controller contributed Git plumbing, lexical and scoped-threshold repair, property-context correction. Actual exact Qwen code approval 46232984796 achieved; independent document review pending.

**Security and privacy** — none in scope (non-security quality-only remediation).

**Resilience and UX** — CI runs on free-model Org only; pause on unavailable route; no auto-merge, no release, no stage advancement.

| Group | Scenarios | Passed with evidence | Status |
|---|---|---|---|
| Core user journeys | 78 | 78 | Passed (green 056facd2c24b7d38876795a3e4ffdc7a135296e1 run 46232907216) — 78/78 real Git fixture probes on exact SHA/run; committed focus tests now in suite; scenario mapping separate |

| Edge cases | 5 | 0 | Pending (independent review required) |
| Security and privacy | 0 | 0 | N/A |
| Resilience and UX | 4 | 0 | Pending (process gates) |

## 4. Founder decisions
1. **Proceed to independent document assessment and supervised existing-agent integration next** (Recommended) — exact code review APPROVE 46232984796 bound to SHA; evidence gaps are process-bound. No stage advance or production readiness claimed.
2. **Extend bounded heuristic or parser scope before integration** — delays review; avoids claiming universal semantic coverage; tradeoff: more probe variants vs. earlier workflow qualification.
3. **Request AST/runtime upgrade** — scope/complexity tradeoff, not inherently paid.

## 5. Risks and what could go wrong
- **Static heuristic blind spots**: multiline matcher variants, comment false positives, spaced paths, negative thresholds — mitigated by expanded probes and review-required flag.  
- **Reviewer reliability and route not enrolled**: bounded Qwen exact APPROVE achieved; prior false threshold finding rejected; need durable workflow qualification beyond single code review.
- **Controller-assisted repair not autonomy**: Kilo regex patch, controller Git/lexical/scoped-threshold/property corrections. No auto-merge, no stage advancement until complete independent document review and existing workflow qualification.
- **Deliberately not doing**: AST/runtime coverage, environment detection, dynamic helper execution, unsupported frameworks, merge-rule changes, security debt, Course/production/credentials/authorization changes.

The final feature contract may add or refine scenarios. Mark scenarios only after reviewing actual test evidence.