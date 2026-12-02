# Launch Operations Runbook — AI Org

Status: operating procedure and launch acceptance contract, not evidence of a live deployment or permission to release. Use current founder charter, AUTONOMY_POLICY.json, SESSION_RECOVERY.md, FOUNDER_DASHBOARD.md and exact owner-authorized pilot scope. This runbook neither widens authorization nor releases standard/scheduled worker holds. Issue #82 is the canonical programme checkpoint; do not create a competing execution ledger.

## 1. Ownership and evidence

| Responsibility | Accountable role | Action and evidence |
| --- | --- | --- |
| Product intent and material strategy decisions | Maya | Approved strategy version, AC mapping; recommend one option; pause affected item only when authority required |
| Incident coordination, architecture and risk | Arjun | Exact failing scope/revision, problem diagnosis, owner, mitigation; retain evidence and replan independent tasks |
| Queue, leases, restart and dependency handling | Kiran / Leela | Unique claim/attempt, exact task and revision, durable checkpoint and no duplicate effects; do not interpret a planned task as active |
| Implementation | Dev / Tara / Ravi / Iris | Scoped artifacts, compatibility/rollback, changed paths, verified commit and meaningful tests |
| Independent quality assessment | Quinn / Rex | Exact output, fixture, reviewer provenance, independent artifact evaluation; no review credit for an author checking their own work |
| Protected preview/deployment and rollback | Sam | Exact authorized SHA, verified CI/reviewer/test evidence, protected target and flags, health/access/smoke, rollback receipt |
| Material intervention | Authorized founder(s) | Version-bound decision and rationale; no routine task-level approval, no implied consent from silence |

Use the approved decision rights in the charter and the machine policy. No one may authorize themselves to weaken a mandatory gate.

## 2. Routine monitoring and exception signals

Each meaningful execution checkpoint records exact repository, parent SHA, PR/head, workflow/run/attempt, task/claim, provider/model/adapter identity as available, artifact digest, verification outcome, outstanding dependencies, next executable action, and authority reference. Verify readback before claiming durable persistence. Never persist credentials, private reasoning traces or unrelated payloads.

Read the newest durable programme checkpoint and authority sources before substantial execution. Validate current-main proof through the existing recovery smoke or equivalent connector reads. A stale pointer needs reconciliation, not replay or silent promotion. Use existing workflow schedules only; report configured future execution separately from a verified running worker or completed trigger. Dashboard scope and timing must remain explicit.

| Signal | Classification | First response |
| --- | --- | --- |
| Missing/invalid/expired route or billing/data-use receipt | Policy gate | Stop affected inference; eligible alternative only under same authorization; record unavailable billing as unknown; no paid fallback |
| Provider quota or HTTP 429 | External availability | Honor provider recovery instructions; bounded retry if eligible, otherwise checkpoint and pause route; do not blindly retry |
| Model/task output truncated or execution boundary reached | Continuation | Preserve complete required scope; checkpoint completed sections and resume from exact artifact/claim where permitted; do not shorten substantive requirements |
| Duplicate lease, consumed claim, stale or conflicting SHA/evidence | Integrity | Quarantine affected transition; validate exact prior disposition and deduplicate; no repeated side effect |
| Invalid/conflicting founder strategy/approval | Material authority | Preserve both decisions; pause affected scope and request only the consequential resolved decision |
| Isolated QA or reviewer rejection | Engineering | Preserve tests/contract and evidence; diagnose; make scoped repair while measurable improvement occurs; unrelated tasks continue |
| Missing checkpoint, Garage unavailable, partial inventory | Continuity | Do not declare complete/zero decisions; persist permitted temporary state, verify sync when restored; block dependent transition only |
| Credential leakage, unauthorized write, unsafe data exposure | Security | Stop affected execution immediately, preserve safe evidence, invoke incident response; prevent further disclosure; do not publish secrets |
| Unsafe preview, wrong SHA, failed access/health smoke | Release safety | Withhold founder invitation; if authorized disable/rollback, verify restored state; no public rollout |

Do not escalate ordinary engineering choices, provider delays that can be recovered safely, or routine PR review/CI monitoring to the founder. Escalate new expenditure, material product/security/privacy/legal/irreversibility decisions, contradictory founder authority, or an external gate only the founder can perform. A genuine test invitation is a business touchpoint, not routine engineering approval.

## 3. Incident response, recovery and rollback

1. **Detect and contain:** identify exact incident and affected task/revision/repository/run; stop only the affected action if safe. Preserve runtime isolation and applicable switches/holds. Do not toggle owner-only switches without authorization; if an external emergency stop needs its owner, escalate immediately with the mechanism and risk.
2. **Record:** severity, exact timestamps, affected actor/attempt, reproduction, observed evidence vs hypotheses, current/last-known-good SHA, containment, outstanding dependencies. Redact secrets and customer data in public evidence.
3. **Recover:** inspect exact prior claim, completion receipt and durable artifact before dispatch. Verify remaining action is still authorized; check idempotency and reconcile stale/ambiguous outcomes; use a new qualified claim only where policy permits. Resume independent work.
4. **Release rollback:** Sam verifies authorized last-known-good target, version, backward compatibility and rollback/flag mechanism. Disable exposure or roll back only within the current release authority; never introduce unapproved migration, production data changes, new spend or public access. Verify restored SHA, health, access allowed/denied tests and absence of duplicate effects; record evidence. If the owner must perform a protected switch, report the exact blocker.
5. **Close:** independent check of containment/recovery, precise unresolved risks, incident lessons and updated tests/decision record. Update Issue #82 pointer after accepted changes and verify remote readback. Report recurrence or evidence gaps; green CI alone is not closure.

## 4. Launch acceptance checkpoints

| Gate | Minimum evidence | Status until independently demonstrated |
| --- | --- | --- |
| Model routing | Current eligible exact model/adapter, provider-enforced no-charge evidence, data/terms permission, deterministic safe fallback and provider-error handling | HOLD for unverified route |
| Agent intelligence | 33/33 trusted normal, edge and adversarial role cases for 11 roles, immutable producer/evaluator identities, independent quality and replay rejection | Objective screens alone never admit |
| Secure live runtime | Credential-free reasoning/tool isolation, controller-authorized durable writes, exact assignment/claim/attempt binding and adversarial recovery/replay tests | Preserve standard and scheduled holds |
| Orchestration | Real specialist handoff evidence, dependency/concurrency handling and resumable progress without duplication | Synthetic integration is supporting evidence only |
| Product pilot | Authorized scoped feature and immutable AC, independent QA/review, exact artifact, no critical/high outstanding defect | No founder test until protected preview proven |
| Founder experience | Evidence-backed dashboard and actual Studio/Chat journey validation, missing/duplicate/stale event handling, exception-based escalation | Static dashboard or deterministic tests not live Studio validation |
| Operations | Recovery proof, monitor signals, authorized rollback rehearsal, known external risks, cost classification, signed-off launch verdict | No automatic launch even if all deterministic CI green |

A founder testing invitation must identify exact authorized deployment SHA, protected URL, what changed, three actionable steps, expected outcomes, current health/access checks, known limitations, and how feedback maps to the result. Public rollout additionally needs version-bound authorization and verified monitoring/rollback.

## 5. Workflow rationalization register

Baseline inspected: adopted main 297880fe2be349a796c1a1fa76f89e58fda77e75. This classification is from workflow source triggers/guards; no workflow was dispatched, disabled or deleted in this audit.

| Workflow | Current role / recommendation |
| --- | --- |
| `model-trial.yml`, `nim-probe.yml` | Explicit legacy held routes that terminate with an error and point to current controlled FCC/qualification. Candidates for retirement only after confirming no callers, preserving evidence, owner authorization and canonical alternatives; do not dispatch. |
| `agent-resume.yml` | Reusable standard recovery held with explicit false guard. Preserve tests/algorithm and hold; not obsolete merely because blocked. |
| `ai-agents.yml` | Standard label/manual/scheduled caller. Do not remove its schedule or change runtime hold without coordinating W3/W4; validate effective scheduled no-op/overhead before consolidation. |
| `fcc-smoke.yml`, `kilo-fcc-smoke.yml`, `multi-provider-smoke.yml`, `free-agent-smoke.yml` | Related but distinct provider/native/adapter/worker scopes. Consolidate only after proving equivalent exact identity, authorization, receipts and tests. Retain current route boundaries. |
| `frontier-plan.yml`, `role-qualification.yml`, `quality.yml` | Evidence producer, synthetic qualification and verification respectively; keep roles distinct. Do not treat objective qualification or quality jobs as independent trusted admission. |
| `course-pilot.yml`, `coach-community-pilot.yml`, `parent-plus-synthetic-pilot.yml`, `safe-trial.yml`, `synthetic-pilot-baselines.yml` | Distinct owner-authorized product/evaluation scopes and fixture baselines; never silently broaden or substitute scope. Review historical usage before possible consolidation. |
| `dashboard.yml`, `mirror.yml`, `founder-intake.yml`, `handbook-connectivity.yml`, `ai-loop.yml`, `agent-worker.yml`, `contract-lock.yml`, `protected-paths.yml` | Separate reporting, durability, intake, connectivity, orchestration, worker and guard functions; no redundancy proven. |

Retirement requires caller and external integration inventory, preserved historical evidence, equivalent checks on exact main, and explicit authority for removal. This runbook is not a deletion decision.

## 6. W6 restriction and truthfulness register

| ID / location | Before and purpose | Quality impact / classification | Current replacement or retained boundary | Evidence / status |
| --- | --- | --- | --- | --- |
| W6-R01 `scripts/build-dashboard.mjs:STAGES/testLinks` | Founder-test label and configured preview URL provided action-oriented ready/testing cues | Could invite premature testing; obsolete inference | Labels are reported signals, preview configured but unverified and no test link until exact protected proof | Dashboard tests: unsafe link/preview and conflict controls; replaced |
| W6-R02 `scripts/build-dashboard.mjs:load` | First matching stage label selected to simplify board | Conflicting state silently resolved; unnecessary | Multiple distinct stage labels produce explicit exception, not founder action | Dashboard tests: conflicting labels; replaced |
| W6-R03 `scripts/build-dashboard.mjs:openItems` | Up to ten 100-item pages; permits bounded operational reads | Legitimate safety bound, not exhaustive inventory; potential unknown count | Retain bound, state partial; preserve observed signals when item is malformed or later read fails | Pagination/partial/malformed tests; retained with improved degradation |
| W6-R04 `scripts/build-dashboard.mjs:qualification` | Checkout ledger and unrelated recent run list, no live recovery proof | Misleading static currentness; unnecessary evidence ambiguity | Validate latest v2 pointer, exact main/checkout, PR/run/job/register and change-during-read check; HOLD on missing/stale; reported next action is not authorization | Stale/missing/failed/race tests; replaced |
| W6-R05 `scripts/build-dashboard.mjs:recent metadata/events` | Latest ten runs per repo, top 15 display and last 15 events; preview summary | Legitimate bounded display but not active-agent proof | Keep samples explicitly labeled; no live-worker assertion, malformed records not raw-dumped | Dashboard tests + smoke inspection; retained with explicit semantics |
| W6-R06 `scripts/build-dashboard.mjs:resources`, `scripts/worker-usage.mjs` | Free engine chip; numeric client usage with null cost and provider confirmation false | Evidence gap, unknown cannot imply zero | Dashboard explicitly distinguishes free-only policy vs unavailable actual cost/usage; owner-provided receipts required for stronger claim | Worker usage tests plus dashboard tests; retained honest telemetry, live billing blocked externally |
| W6-R07 `governance/FOUNDER_DASHBOARD.md:2`, `AGENTS.md:1` | About two minutes for primary founder decision/report; long docs in repo | Legitimate attention UX target, not an agent output truncation limit | Preserve primary concise summary and expandable/linked full evidence; full underlying deliverable unaffected | Source contract audit; retained |
| W6-R08 `governance/SESSION_RECOVERY.md` | Latest programme checkpoint and current exact proof required; two-page lookup in recovery smoke | Legitimate evidence/efficiency guard; stale cannot become green | Dashboard shows HOLD and links canonical ledger; use current durable checkpoint, not whole historical replay | Existing recovery contract and new dashboard tests; retained |
| W6-R09 Workflow dashboard job timeout and concurrency | Five-minute runner limit and cancellation of superseded static generation | Legitimate infrastructure and report refresh bound, not substantive role limit | Keep read-only bounded queries and explicit missing coverage. Monitor timeouts; no report-readiness inference from skipped/failed job | Workflow source inspection; retained |
| W6-R10 Studio integration and launch operations | Handbook artifact only; no verified external Studio deployment/feedback or rollback in this scope | Real implementation/evidence gap | Operational gate/runbook and honest UI status; external integration requires separately authorized tests | No live Studio/production claims; pending proof |

Exact change evidence is the merged PR and associated CI once integrated; local tests do not prove operational execution. Do not infer overall readiness from this register.

Additional reporting control W6-R11: `scripts/agent-dashboard.mjs` formerly rendered an arbitrary supplied `running` label with a green status and defaulted missing source to a fresh generated timestamp. The local legacy renderer now explicitly identifies reported status, source timestamp vs fresh artifact timestamp, and unavailable worker evidence. This is a reporting correction, not a new runtime monitor. Covered by the dashboard regression suite.
