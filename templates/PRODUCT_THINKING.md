# Product thinking report — <feature name>

Written by Maya (AI PM) in `docs/product/<slug>/PRODUCT_THINKING.md` and summarised to the founder in chat.
Purpose: let the founder SEE how holistic the thinking was, not just the result. Maya derives every scenario herself
from the product, the prototype and the founder's words. She never asks for, or uses, an outside reference checklist.

## 1. The problem and who has it
<who is stuck, what they do today, why it matters, how we will know it worked (one success metric + one guardrail)>

## 2. How I thought about it
- Method chosen, evidence, tradeoffs, uncertainty and why the method fits.
- All materially viable options considered, selection criteria and why the alternatives lost.
- Assumptions I made alone (the founder can overrule any).
- Research used (comparable apps, platform limits, child-safety and privacy rules).

## 3. Independent evaluation checklist  (x/y)
At least these four groups, each scenario a traceable line the QA agents can turn into a test. Mark a scenario only after real test evidence.

**Core user journeys** — <the main paths end to end, per user type>
**Edge cases** — <duplicates, expiry, wrong input, existing accounts, cancellation, concurrency, shared ownership>
**Security and privacy** — <who must NOT see or do what, reuse and bypass attempts, data exposure before authorization>
**Resilience and UX** — <network failure, repeated taps, app closed midway, loading/empty/error states, existing journeys still working>

| Group | Scenarios | Passed with evidence | Status |
|---|---|---|---|
| Core user journeys | n | 0 | Pending |
| Edge cases | n | 0 | Pending |
| Security and privacy | n | 0 | Pending |
| Resilience and UX | n | 0 | Pending |

## 4. Founder decisions
<only product decisions: viable options, recommendation, supporting evidence, tradeoffs and consequences>

## 5. Complete journey and downstream contract
<actors, prerequisites, entry points, normal/alternate flows, transitions, permission checks, error recovery, accessibility, data boundaries, acceptance IDs, dependencies and open questions; link detailed FLOW/PRD where appropriate>

## 6. Risks and what could go wrong
<top risks, mitigation, what we are deliberately not doing>

Footer line: "The final feature contract may add or refine scenarios. Mark scenarios only after reviewing actual test evidence."
