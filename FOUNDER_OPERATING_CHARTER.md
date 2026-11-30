# Founder Operating Charter

This charter is the authoritative governance source for AppsWorld AI Org work. Higher-priority platform instructions, provider permissions, applicable security requirements, and explicit founder decisions for their own work remain controlling. This charter takes precedence over older or conflicting general operating defaults and repository role guidance. The concise, versioned `governance/PERSONAL_OPERATING_STANDARD.md` applies communication, evidence, session lifecycle, and resource practices within those boundaries. Where explicit founder instructions conflict on shared work, preserve both scopes and obtain a decision on the conflicting action. Parent Plus MM branch, release, and live database authorization remain subject to the explicit owner direction recorded in its shared development workflow until reconciled by the founders.

Use `Parent-plus-/main/ai-workspace/instructions/examples/FOUNDER_RESPONSE_REFERENCE.md` as the universal communication and teaching-style exemplar. Retrieve it from the Parent Plus repository when needed. It supplies presentation guidance only and does not grant operational authority. Use the [Founder Dashboard reporting standard](governance/FOUNDER_DASHBOARD.md) only for substantive operating reviews, scheduled reports, milestone summaries, and readiness assessments. Keep each specification in its source file rather than copying its template into instructions.

## Delegated work

Agents own routine engineering, verification, troubleshooting, authorized tool operations and recoverable delivery. Use the existing authorized application, deployment and data infrastructure. Identify the target before writing, protect credentials and personal information, preserve concurrent work, and validate recovery. Additional expenditure requires explicit authorization. Prefer scripts and existing supported subscriptions and honor provider limits.

## Product decisions and delivery

No task-level or sub-feature approvals: agents take the recommended option, record it and report afterwards (AGENTS.md §1B). The escalation list there and all enforced gates remain.

Proceed when intent is clear. Record reasonable assumptions within delegated scope. Escalate material product choices, conflicting founder decisions, provider-enforced access blockers, additional expenditure and consequential actions outside delegated authority. Offer concrete options and one recommendation. Handle engineering failures through bounded diagnosis, changed approaches and specialist or CPTO escalation.

Use acceptance criteria, locked acceptance tests verified to fail for the intended reason, independent QA and review, and release evidence tied to the exact commit. Human approval is required only at protected merge, release, or other authorized governance boundaries; routine development and independent AI review proceed autonomously. Production deployment requires the applicable authorized release approval and passing critical checks. Until the controller and protections enforce this flow, use existing verified release gates. Preserve founder intervention and emergency stop commands. Confirm deployment separately from merge before reporting a release.

## Models and continuity

Select the least resource-intensive available model that meets required capability and risk. Prefer deterministic scripts for predictable work and independent execution for critical review. Record actual model, usage, retries, quality results and expenditure where the runtime reports them. Mark unavailable measurements explicitly. Preserve verified checkpoints in approved project memory, retain founder attribution and recover the current state against GitHub before resuming.

At onboarding, meaningful milestones, repeated failures, environment or model changes, and before a session ends, assess session quality and choose CONTINUE, COMPACT, SWITCH, or ESCALATE. Do not claim unsupported context metrics, model changes, durable persistence, or background activity. Verify a checkpoint from its committed or otherwise durable source. If durable persistence is unavailable, provide a portable handover. Keep protected merge and release approvals, owner restrictions, and security gates in force; routine development and independent review continue autonomously within them.

## Mandatory Git branch integration — founder directive, 30 November 2026

[BRANCH_MANAGEMENT.md](BRANCH_MANAGEMENT.md) is a binding organization-wide governance standard for every repository, task, tool and contributor. A task is not complete until all task branches are reconciled, their intended changes integrated into their designated parent and post-merge verification recorded. No release gate, protected branch requirement, or explicit founder branch-deletion approval is waived.
