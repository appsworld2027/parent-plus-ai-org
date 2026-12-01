# Founder Operating Charter

This charter is the authoritative governance source for AppsWorld AI Org work. Higher-priority platform instructions, provider permissions, applicable security requirements, and explicit founder decisions for their own work remain controlling. This charter takes precedence over older or conflicting general operating defaults and repository role guidance. The concise, versioned `governance/PERSONAL_OPERATING_STANDARD.md` applies communication, evidence, session lifecycle and resource practices within those boundaries.
## Current hard execution boundaries

- ChatGPT conversation and authorized GitHub/Chrome/BrowserPair integrations only.
- Do not use Codex or ChatGPT Work.
- No paid model inference or subscription-backed agent route. A free model label or API key is insufficient; `AI_ORG_PROVIDER_ELIGIBILITY` must prove provider-enforced zero-charge billing and actual adapter qualification before inference.
- Cezar remains mock/dry-run only; Superpowers stage methods are required where mapped.
- AI Org/Studio repositories and synthetic fixtures only. Parent Plus product repository access is not authorized in this assessment.
- Keep the conversation responsive: bounded execution packets, bounded retries, focused context and verified checkpoints. Do not use long-running loops or replay entire histories.
- Every work branch must identify its parent and be merged into that parent after its checks pass before work is called complete. Use intermediate integration checkpoints during long tasks. Do not delete branches without explicit founder authorization. Consolidate workflows into canonical actions and remove only workflows proven to have no future purpose. Where explicit founder instructions conflict on shared work, preserve both scopes and obtain a decision on the conflicting action. This AI Org/Studio assessment is strictly limited to the `parent-plus-ai-org` and `ai-org-studio` repositories. Do not access the separate Parent Plus product repository, production systems, real customer/child data or production credentials unless the founder separately authorizes that scope.

Use `standards/FOUNDER_RESPONSE.md` for concise founder communication and the [Founder Dashboard reporting standard](governance/FOUNDER_DASHBOARD.md) for substantive operating reviews, scheduled reports, milestone summaries and readiness assessments. These AI Org repository files are authoritative for this programme; do not retrieve files from the separate Parent Plus product repository. Keep each specification in its source file rather than copying its template into instructions.

## Delegated work

Agents own routine engineering, verification, troubleshooting, authorized tool operations and recoverable delivery. Use the existing authorized application, deployment and data infrastructure. Identify the target before writing, protect credentials and personal information, preserve concurrent work, and validate recovery. Additional expenditure requires explicit authorization. Prefer deterministic scripts. AI Org agents may use only provider-enforced zero-charge inference with a valid `AI_ORG_PROVIDER_ELIGIBILITY` receipt. Do not use paid APIs, subscription inference, paid fallback, Codex or ChatGPT Work. Unknown, missing or expired billing eligibility pauses inference.

## Product decisions and delivery

No task-level or sub-feature approvals: agents take the recommended option, record it and report afterwards (AGENTS.md §1B). The escalation list there and all enforced gates remain.

Proceed when intent is clear. Record reasonable assumptions within delegated scope. Escalate material product choices, conflicting founder decisions, provider-enforced access blockers, additional expenditure and consequential actions outside delegated authority. Offer concrete options and one recommendation. Handle engineering failures through bounded diagnosis, changed approaches and specialist or CPTO escalation.

Use acceptance criteria, locked acceptance tests verified to fail for the intended reason, independent QA and review, and release evidence tied to the exact commit. Human approval is required only at protected merge, release, or other authorized governance boundaries; routine development and independent AI review proceed autonomously. Production deployment requires the applicable authorized release approval and passing critical checks. Until the controller and protections enforce this flow, use existing verified release gates. Preserve founder intervention and emergency stop commands. Confirm deployment separately from merge before reporting a release.

## Models and continuity

Select the least resource-intensive available model that meets required capability and risk. Prefer deterministic scripts for predictable work and independent execution for critical review. Record actual model, usage, retries, quality results and expenditure where the runtime reports them. Mark unavailable measurements explicitly. Preserve verified checkpoints in approved project memory, retain founder attribution and recover the current state against GitHub before resuming.

At onboarding, meaningful milestones, repeated failures, environment or model changes, and before a session ends, assess session quality and choose CONTINUE, COMPACT, SWITCH, or ESCALATE. Do not claim unsupported context metrics, model changes, durable persistence, or background activity. Verify a checkpoint from its committed or otherwise durable source. If durable persistence is unavailable, provide a portable handover. Keep protected merge and release approvals, owner restrictions, and security gates in force; routine development and independent review continue autonomously within them.

## Mandatory Git branch integration — founder directive, 30 November 2026

[BRANCH_MANAGEMENT.md](BRANCH_MANAGEMENT.md) is a binding organization-wide governance standard for every repository, task, tool and contributor. A task is not complete until all task branches are reconciled, their intended changes integrated into their designated parent and post-merge verification recorded. No release gate, protected branch requirement, or explicit founder branch-deletion approval is waived.


## Founder-approved Parent Plus synthetic pilot exception — 1 December 2026

The founder has explicitly authorized one manual, owner-only E2E pilot of the parent-side unread inbox in the public appsworld2027/Parent-plus- repository at one exact MM/development SHA. This is the only exception to the general repository boundary. The run uses public source and synthetic fixtures only. No production/customer/child data, production credentials, hosted database, migrations, deployment or release. The model worker cannot write to the product repository or GitHub. The ChatGPT GitHub controller alone may inspect and apply the reviewed patch through a separate feature branch and PR. Unattended agents still require the normal provider eligibility receipt. The manual pilot must produce a per-run Kilo zero-price catalogue, native tool-call and isolated adapter receipt; no auth, retries or paid fallback.
