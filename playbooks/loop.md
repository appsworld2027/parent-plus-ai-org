# AI Org delivery loop — canonical lifecycle

This playbook describes the intended product-delivery lifecycle. The binding controls are FOUNDER_OPERATING_CHARTER.md, AGENTS.md, the canonical machine policy and the current feature contract. A stage label or model statement never overrides a deterministic gate.

## End-to-end flow

| Stage | Accountable role | Exit evidence |
|---|---|---|
| Idea and discovery | Maya | Attributed initiative, user problem, evidence/assumptions, alternatives and measurable outcome |
| Strategy decision | Founders | Explicit version-bound approval of objective, scope, non-goals and reserved decisions |
| Product contract | Maya | Versioned PRD, stable acceptance-criteria IDs, behavior/state/permission matrix and traceability |
| Architecture and UX | Arjun / Iris | ADR, data/API contracts, failure modes, accessible interaction states, rollback and risk plan |
| Delivery planning | Arjun / Kiran / Leela | Dependency graph, one accountable owner per task, path/schema/API scope, resource locks and checkpoint |
| Acceptance lock | Quinn / Arjun | Independently authored tests, intended RED evidence, challenger verdict, clean-control and mutation evidence, immutable lock |
| Build and specialist work | Lane owner / Dev / Tara / Ravi | Scoped implementation, exact commit, reproducible checks, migration/integration evidence as applicable |
| Independent QA | Quinn | Executed acceptance and regression results mapped to the exact candidate SHA |
| Independent review | Rex | Fresh-context verdict on exact diff/SHA with findings and evidence; no self-review |
| Integration | Sam / controller | Merge into the recorded immediate parent, post-merge verification and updated branch register |
| Founder preview | Sam | Exact integrated revision deployed to an authorized isolated founder preview; smoke, access and rollback evidence |
| Feedback and repair | Maya / lane owner | Feedback classified as defect/change/preference, linked to AC and version; repair and retest evidence |
| Public rollout | Founders / Sam | Explicit version-bound rollout authorization, monitored release and verified rollback/disable capability |

## Authority and approvals

- Founders approve strategy and other reserved consequential decisions. Technical implementation, ordinary sequencing and reversible engineering choices remain with accountable agents inside the approved scope.
- Approval is explicit, attributable and version-bound. Never infer approval from silence.
- Never post or sign a founder approval on a founder's behalf. The authorized founder must perform the approval through the supported interface.
- Do not add routine founder approval stops that are not required by the current policy; do not remove existing hard gates until replacement controls are implemented and independently verified.
- A failed gate blocks only the affected transition. Other independent, safe tasks may continue.

## Execution and trust rules

- GitHub Actions is the canonical unattended orchestration layer. Studio is a read/command interface to canonical state, not a second autonomous engine. Garage holds curated, versioned memory and recovery records.
- Unattended model inference is free-only and fail-closed. Require a current provider-enforced zero-charge eligibility receipt, approved data terms, exact model identity and qualified adapter before any call. Unknown or expired evidence means pause; never use a paid fallback.
- Choose the most effective authorized tool under the Founder Operating Charter. Use Cezar for repeatable workflows and qualify its free-model route before enabling live execution. Apply Superpowers stage-specific methods and retain evidence of their use.
- No claim of execution from configuration, labels, planned tasks or a green workflow with skipped jobs. Every result is bound to exact inputs, outputs and commit/artifact hashes.
- Retries are bounded and idempotent. Reconcile external effects before retrying. Preserve failures and repair evidence; never weaken acceptance criteria to make a run green.
- Every working branch records its immediate parent, starting SHA, purpose and destination. Merge into that parent, verify it, then reconcile parent-to-parent until the authorized destination is reached. No task is complete with an outstanding unmerged branch.
