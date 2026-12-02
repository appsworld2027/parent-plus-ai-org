# Quality-first delivery standard — founder direction, 2 December 2026

## Purpose
Deliver complete, evidence-grounded product and engineering work using qualified free routes. Resource efficiency means avoiding redundant work, not shortening requirements, reasoning summaries, test evidence or handovers. A model's actual context/output/quota constraints are transport limits, never acceptance criteria. Do not claim completion if any required artifact is missing or truncated.

## Required downstream artifacts
| Role | Deliverable and evidence |
|---|---|
| Maya — product | Problem, users, success metrics, alternatives, assumptions, PRD, complete journey/state transitions, accessibility, privacy, edge cases, acceptance IDs and decisions. |
| Arjun — CPTO | Architecture and ADRs, dependencies, interfaces and invariants, security, data flow, failure handling, rollout/rollback and acceptance traceability. |
| Iris — design | Flows, screens, interaction states, responsive/accessibility behavior, copy and visual acceptance. |
| Kiran / Leela — delivery | Dependency DAG, owners, sequencing, risks, blockers, checkpoints, integration and explicit next actions. |
| Dev — engineering | Implemented diff, source/test references, build commands, failure recovery and known gaps. |
| Tara — database | Schema/contracts, access/RLS, isolation, migrations/rollback if authorized, data correctness and tests. |
| Ravi — integration | API and event contracts, errors, idempotency, mapping, retries, observability and evidence. |
| Quinn — QA | Acceptance and negative-test traceability, non-vacuity, red/green and regression evidence, accessibility/privacy cases. |
| Rex — independent review | All material findings, severity, exact source evidence, remediation and independent verdict. |
| Sam — release | Build provenance, release readiness, deployment/rollback plan, founder demo and explicit release gate. |

## Continuity
Each handoff provides source revision, required outcomes, complete decision rationale (not private reasoning traces), alternatives, constraints, artifact locations/hashes, tests and actual results, unresolved work, dependencies and next action. The receiver reads relevant predecessor artifacts in full before approval or build; an excerpt is not a substitute. Use coherent packets with source indexes and verified checkpoints; never silently discard missing context. If a provider limit or quota is reached, record exact progress and missing work, then resume a qualified zero-cost route when available. Never replay unverified mutations or weaken a test to pass.

## Boundaries
No paid inference, no credentials or customer/child data in prompts, no bypass of controller isolation, independent qualification, locked acceptance, protected branch checks or founder release approval. A synthetic pilot's scope and authorization remain unchanged. Short founder overviews are presentation choices; all underlying artifacts must remain complete.

## Migration / outstanding runtime work
The original audit identified fixed packet/worker limits, onboarding truncation, reviewer limits, pilot context and missing predecessor propagation, fixed repair loops, provider capacity and qualification constraints. Implementation now expands packet targets and native session capacity, preserves complete specialist artifacts with hash receipts, and isolates restricted smoke outputs from delivery targets. These changes are not live-validated; progress-based loop continuation, actual provider capability qualification, and all-role execution remain outstanding. Every migration must update tests, verify actual adapter capacity, preserve scoped permissions, and demonstrate checkpoint/resume and full artifact transfer in a synthetic run. Historical trial evidence must not be rewritten.

## Evidence-based acceptance repair continuation
The acceptance-test controller now treats its numeric retry target as a no-progress fallback, not a ceiling on demonstrated improvement. Beyond that target, another repair is allowed only when an exact-revision GitHub Actions grader report shows a strict subset of unresolved failure IDs/problems, the contract bytes and test inventory are unchanged, and the preceding repair request is controller-authenticated. Missing, duplicate, malformed, forged or incomparable reports do not authorize continuation. Controller comments are paginated, retain the exact failed revision and state why further repair was admitted or paused. Success still requires the normal gate and independent signoff. No automatic retry after possible writes or provider faults. Build and reviewer repair loops need their own machine-readable evidence before adopting this rule.


## Evidence-based independent code-review continuation

The ordinary repair-round target is a no-progress fallback, not a ceiling on verified improvement. For build PRs, Rex maintains stable finding IDs and an exact-head machine-readable review receipt. Beyond the target, Kiran may continue only when the configured independent reviewer account is authenticated; the current and previous receipts bind exact descendant commits; the approved feature contract hash and locked acceptance-test tree SHA are unchanged; implementation files changed; and the unresolved finding set strictly decreased without introducing a new finding. The controller persists its admission decision, source fingerprints, resolved IDs and remaining IDs in a GitHub comment. Missing, duplicate, malformed, unauthenticated, stale or incomparable receipts fail closed and pause for AI diagnosis. An approval on the current exact head is never blocked merely because earlier rounds occurred. This mechanism does not authorize automatic replay after provider faults or possible writes, weaken QA, or bypass independent review and release gates.