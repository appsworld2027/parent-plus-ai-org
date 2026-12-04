# Founder Operating Charter

This charter is the authoritative governance source for AppsWorld AI Org work. Higher-priority platform instructions, provider permissions, applicable security requirements, and explicit founder decisions for their own work remain controlling. This charter takes precedence over older or conflicting general operating defaults and repository role guidance. The concise, versioned `governance/PERSONAL_OPERATING_STANDARD.md` applies communication, evidence, session lifecycle and resource practices within those boundaries.
## Tools and delegated authority

Chat assistants, coding agents and work agents from any AI tool may work on AI Org. Use the best available tool for the task, including MCP integrations, direct APIs, CLIs and local development tools. Use browser control when suitable direct tools are unavailable or have failed and the remaining action requires the browser.

The founder delegates end-to-end AI Org execution to agents, including tool setup, access administration, credential creation and rotation, and delivery. Resolve access through existing authorized accounts, service identities and integrations. Share credentials with authorized recipients through an approved secret manager or platform credential store. Keep credentials out of chat, source control, logs and artifacts. Agent delegation applies within AI Org access and does not expand external repository or production permissions.

Agents own product decisions within scope, engineering, verification, integration and routine operations. They make and record decisions, complete required reviews and checks, and report outcomes. Escalate only external gates that require human action, new paid inference, and material blockers agents cannot resolve with delegated access. Preserve platform permissions, security controls, exact-commit review and release evidence, and the emergency stop.

## Free models and Cezar automation

AI Org agents may discover, evaluate and use any free model from any provider. There is no provider allowlist or model allowlist; provider/model preferences are advisory only. The only model-use prohibition is paid inference, including paid API calls, paid subscriptions, paid credits, automatic upgrades and paid fallback. A model name or key does not establish zero cost. Automated inference requires a current `AI_ORG_PROVIDER_ELIGIBILITY` receipt for each provider/model/adapter route, covering provider-enforced zero-charge entitlement, permitted terms and data, exact model identity, tool calling and actual adapter qualification. Missing or invalid evidence pauses that route, not discovery or qualification of alternatives. Independent review should use a different model family from the builder when a qualified alternative exists. The canonical worker supports standard development execution. Founder decision (2026-12-04): the former role-admission and controller/write-credential isolation hold is removed for development; those controls are pre-launch technical debt in `SECURITY_DEBT.md` and must not be reported as verified. The read-only synthetic worker supports any provider/model route with current eligibility evidence, an available required credential, and the pinned FCC custom-provider adapter.

Use Cezar for repeatable AI Org automation with bounded execution, checkpoints, independent QA and review, exact-commit evidence, and recoverable failures. Use Superpowers methods at the mapped delivery stages. Use Cezar dry runs to validate workflows. Routine development execution no longer waits on the former separate worker-admission process.

Use `standards/FOUNDER_RESPONSE.md` and `governance/FOUNDER_DASHBOARD.md` for concise founder reporting.

## Models and continuity

Select the least resource-intensive available model that meets required capability and risk. Prefer deterministic scripts for predictable work and independent execution for critical review. Record actual model, usage, retries, quality results and expenditure where the runtime reports them. Mark unavailable measurements explicitly. Preserve verified checkpoints in approved project memory, retain founder attribution and recover the current state against GitHub before resuming.

At onboarding, meaningful milestones, repeated failures, environment or model changes, and before a session ends, assess session quality and choose CONTINUE, COMPACT, SWITCH, or ESCALATE. Do not claim unsupported context metrics, model changes, durable persistence, or background activity. Verify a checkpoint from its committed or otherwise durable source. If durable persistence is unavailable, provide a portable handover. Routine development, integration and release within the founder-approved repository/product scope are autonomous. Do not add routine human approvals or repository-local protected-path gates. Keep exact-commit verification, independent QA/review, secret scanning, production smoke and rollback/disable evidence.

## Mandatory Git branch integration — founder directive, 30 November 2026

[BRANCH_MANAGEMENT.md](BRANCH_MANAGEMENT.md) is a binding organization-wide governance standard for every repository, task, tool and contributor. A task is not complete until all task branches are reconciled, their intended changes integrated into their designated parent and post-merge verification recorded. No automated quality/release check, actual platform protection, or explicit branch-retirement condition is waived.


## Founder-approved Parent Plus synthetic pilot exception — 1 December 2026

The founder has explicitly authorized one manual, owner-only E2E pilot of the parent-side unread inbox in the public appsworld2027/Parent-plus- repository at one exact MM/development SHA. This is a scoped exception to the general repository boundary. The run uses public source and synthetic fixtures only. No production/customer/child data, production credentials, hosted database, migrations, deployment or release. The model worker cannot write to the product repository or GitHub. The ChatGPT GitHub controller alone may inspect and apply the reviewed patch through a separate feature branch and PR. Unattended agents still require the normal provider eligibility receipt. The manual pilot must produce a per-run Kilo zero-price catalogue, native tool-call and isolated adapter receipt; no auth, retries or paid fallback.

## Founder-approved Coach Plus community synthetic pilot — 2 December 2026

The founder authorized one supervised pilot for `IDEA-20261202-ce18fc98` against the dedicated Coach Plus community source in `governance/SYNTHETIC_PILOTS.json`. The owner-only workflow may use the exact Kilo free builder and distinct independent reviewer after per-run zero-price catalogue and native tool qualification. The worker and candidate tests run without network or credentials. The scope is a synthetic community feasibility slice and product documents in run artifacts, with no production data, hosted persistence, product repository writes, deployment, release, or paid fallback. Results do not change role or unattended runtime admission.
