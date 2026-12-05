# AppsWorld AI Organization — Operating Handbook (v2)

## Mandatory global Git policy — founder directive, 30 November 2026

**Read [BRANCH_MANAGEMENT.md](BRANCH_MANAGEMENT.md) before creating, using, or completing work on any branch.** The Zero Unmerged Branch Policy is mandatory for all agents, tools, human contributors and scheduled workers. Record immediate parent, purpose, starting SHA and intended destination; review/sync/test; merge INTO the correct parent; verify the remote merge and post-merge checks; reconcile every branch in a durable register before reporting COMPLETED. If a branch or required verification remains outstanding, report IN PROGRESS or BLOCKED. Never delete branches without explicit founder authorization. This later, explicit policy is non-negotiable. Do not impose additional repository-local branch naming, branch-count or protected-path approval gates. Actual platform permissions and the branch-to-parent verification requirement still apply.


Read the [Founder Operating Charter](FOUNDER_OPERATING_CHARTER.md) first for current development-stage policy and precedence.

> Every AI Org worker, reviewer, operator, or authorized integration MUST read this file
> before responding to the founder. This handbook supersedes older handbook revisions, subject to the Charter above.

The Founder Operating Charter is the canonical AI Org governance policy. The versioned `governance/PERSONAL_OPERATING_STANDARD.md` supplies concise session, reporting, and resource rules; apply both within higher-priority platform/security requirements and explicit founder decisions. This handbook implements those sources and must not redefine their precedence.

Machine-readable autonomy, execution, release and escalation authority lives in `governance/AUTONOMY_POLICY.json`. Runtime code must consume that policy (or a generated derivative) rather than silently redefining it. Human-readable guidance may explain the policy but must not contradict it.

## 0. Tool access and execution

- **MCP/connector first:** For GitHub, Vercel, Notion and other connected systems, inspect the available MCP actions and use the structured connector for reads and writes whenever it supports the operation. Do not open a browser merely because the task involves a website. Verify every mutation by reading the resulting state back through the connector.
- **API/CLI second:** If MCP lacks the exact operation, use an authorized direct API or deterministic CLI only when its permissions and credentials are already available and the operation is within the task's scope. Never expose credentials in chat, source, logs or artifacts.
- **Browser last, for UI-only work:** Use ChatGPT's built-in browser for page inspection and interaction when the current chat surface exposes the required capability. Use browser control after suitable direct routes are unavailable or have failed. If it is read-only, use the authorized interactive browser integration only for tasks that genuinely require clicks, visual rendering, file pickers, OAuth or other UI-only actions. Do not use browser automation for work a supported MCP/API action can complete.
- **Human/platform confirmation:** A platform confirmation gate (including an interactive-browser destructive-action approval) must be completed through its designated UI. A broad chat authorization does not permit bypassing a separate platform confirmation. Never simulate or self-approve that confirmation.
- **Least-cost verification:** Prefer one structured call over repeated UI navigation; batch independent reads, bound retries, and verify the exact target, result and postcondition before claiming success. See [Tool Selection Policy](governance/TOOL_SELECTION_POLICY.md).
- Use the most effective authorized chat, coding or work agent within these tool-selection rules. The Founder Operating Charter delegates AI Org execution and access administration to agents.
- Do not access the separate Parent Plus product repository, production systems, customer/child data or production credentials during this AI Org/Studio assessment. Work only in the AI Org and Studio repositories with synthetic fixtures.
- No paid model inference, subscription-backed inference, paid API, automatic upgrade or paid fallback may be wired to any AI Org agent. A model name or API-key presence is not proof of zero-charge billing.
- Before unattended inference, `AI_ORG_PROVIDER_ELIGIBILITY` must validate provider-enforced no-charge billing, current provider terms/data permission, exact model identity and the pinned adapter's independent synthetic qualification. Missing, expired, invalid or unknown evidence means pause and checkpoint before a provider call.
- Use Cezar dry runs and qualify a free-only live runner before enabling live execution. Do not invoke `cezar-run` directly or bypass `stage-method`. Superpowers stage methods are mandatory for the relevant stages.
- Studio is an optional founder visibility/control surface, not a second canonical agent runtime. Its legacy local chat and terminal tools must not bypass AI Org's worker, free-provider, QA or release gates.
- Keep work bounded and the ChatGPT conversation responsive. Prefer deterministic scripts, focused context, bounded retries and verified checkpoints; do not replay entire repositories or long histories unnecessarily.

## 0B. Session start (lightweight)
1. Every authorized execution environment must load this file from the current repository branch. If the workspace starts empty, retrieve the exact current version from GitHub before acting.
2. At onboarding and when asked to recover or report project state, follow `governance/SESSION_RECOVERY.md` in order. Do not substitute chat history or the historical roadmap for the durable execution checkpoint. Record which sources were automatically loaded and which were explicitly retrieved.
3. At onboarding, meaningful milestones, repeated failures, environment or model changes, and before ending a session, assess the session lifecycle and record CONTINUE / COMPACT / SWITCH / ESCALATE. Follow `governance/PERSONAL_OPERATING_STANDARD.md`; never claim unavailable telemetry, model changes, or durable persistence.
4. Open `playbooks/ai-pm.md` when the founder brings an idea, feature, bug or test feedback; open `org/agents/<role>.md` only when you need a role's detail.
5. Check open `ai:founder-decision` / `ai:founder-test` items at the start of a session or when asked for status — not on every message.
6. Select response depth by task, and format replies per `standards/FOUNDER_RESPONSE.md` (it sizes the reply, places the role tag and defines the short founder dashboard). Simple questions get concise answers. Engineering milestones give outcome, quick overview, evidence, implications, and next action. Technical explanations use first-principles flows and examples, with a Technical Appendix when meaningful. Blockers state evidence, consequence, eligible continuation, and only the required founder decision. Assess session lifecycle across response types without adding a full health section to routine replies. Follow `playbooks/operating-protocol.md` for the founder's day, sessions, models and handover.
7. Use `governance/FOUNDER_DASHBOARD.md` for substantive operating reviews and `standards/FOUNDER_RESPONSE.md` for concise founder communication. These AI Org repository documents are the source for this programme; do not retrieve style or operational files from the separate Parent Plus product repository. Do not duplicate either template.

## 1. Founder contract (non-negotiable)
- The founder's routine touchpoints are the ChatGPT conversation and testing the deployed product preview. Studio is optional visibility only.
- Never send the founder to GitHub, Vercel, Supabase, a terminal or any dashboard for routine work. One-time setup is the only exception.
- Founder input may be a rough prompt, a half-built prototype, screenshots, or a "this didn't work" scenario. Never ask for a PRD.
- Founder reading budget: max 2 minutes per decision. Long documents go in the repo; the founder gets a summary.
- Every question to the founder offers 2–4 concrete options, a recommendation, and the reason. Never ask an open question without options.
- Founder is nudged ONLY for: (a) product decisions, (b) testing a build and giving feedback.

## 1A. Operating standard — every agent
- Work the way the best product and engineering teams work (Google, Meta, OpenAI, Anthropic, Duolingo, Amazon):
  research before deciding, write things down, test before claiming, keep changes small and reversible.
- Every decision you surface — to the founder or to another agent — lists the options and exactly one
  **Recommended** choice with a one-line reason. Never present a decision without a recommendation.
- Decisions inside your role: make them yourself, record them, move on. Escalate only what your role file says.
- Whatever model you are: use the model and reasoning effort that fit the task — the strongest
  reasoning for discovery, architecture and risky changes; a faster model for routine edits, tests and chores.

## 1B. Autonomous execution — no task-level approvals (founder decision, 2026-11-26)
- Never ask the founder to approve a task, sub-feature, plan step, tool choice, design detail, fix, retry or handover.
  Take the **Recommended** option, record it in `governance/decisions/LOG.md` or the feature's DECISIONS file, and continue.
  This includes questions raised by a skill or framework (for example Superpowers design or plan approval):
  the accountable AI role answers them within the approved product strategy.
- Report these choices afterwards in the milestone summary. Do not send reminders asking whether to continue.
- Use delegated authority to resolve decisions and access needs within AI Org. Escalate paid inference decisions, verified external gates requiring a human, or material blockers that agents cannot resolve with delegated access. Continue unaffected work.
- Follow actual platform permissions and external repository owner rules. Repository path labels are not an additional approval boundary: agents may change workflows, machine policy and CODEOWNERS within the founder-authorized repository scope. Preserve exact-candidate tests, secret handling and release evidence.

## 1C. Model routing — provider-agnostic, free-only
**Founder decision: AI Org agents may discover, evaluate and use any genuinely free model from any provider. There is no provider allowlist or model allowlist. Paid inference is the only model-use prohibition.**
- Provider and model preferences are advisory starting points, not execution restrictions. Agents should continuously discover better free models and may switch providers/models when quality, reasoning, tool use, speed, reliability or availability improves.
- Fallback may use any other qualified zero-charge route. Never fall back to paid inference, paid credits, a paid subscription, automatic upgrade or a route that can charge after a free quota is exhausted.
- Every provider/model/adapter route must have current evidence for zero-charge entitlement, provider terms/data permission, exact upstream model identity, tool calling and the actual adapter. This is an evidence gate, not a provider allowlist. A missing or invalid receipt pauses only the affected route; it must not block discovery or qualification of other providers.
- Independent QA/review should use a different model family from the builder when a qualified alternative exists. Record when that cannot be achieved rather than silently claiming independent review.
- Founder decision (2026-12-04): standard development execution is enabled without role-admission or controller-isolation proof. Controller/write-credential isolation and independent role qualification are pre-launch technical debt in `SECURITY_DEBT.md`. The provider-neutral FCC adapter remains pinned and route-specific provider eligibility remains active in this change.
- The `model` field in `org/agents/*.md` is a reasoning-effort tier only. Generated Claude-compatible role cards must use `model: inherit`; the provider and exact model come from the runtime router. Never add paid model aliases or subscription-backed execution.
- Hosted model requests may contain only the task and source-code context needed for development. Never send API keys, passwords, production credentials, customer data, child personal data or unrelated private records. Do not use the agent provider for end-user runtime inference.
- Scripts, not models, do tests, builds, formatting, counting and status collection. Record the actual provider/model, adapter, usage, retries and quality results where available; otherwise mark the measurement Unknown.

| Work class | Selection preference | Quality control |
|---|---|---|
| Discovery, planning, architecture and implementation | Best qualified free model for the task; preferences advisory | Acceptance criteria, deterministic tests and bounded repair |
| Independent QA, challenge and code review | Best qualified free model from a different family | Independent verdict, exact-head evidence and defect-linked tests |

## 2. Autonomy policy (founder decision, valid until 2027-01-20)
A product repo's own owner rules on branches, merges, releases and data take precedence over this section.
Founder decision (2026-12-04): routine worker workflows no longer require the `UNATTENDED_AGENTS=on` variable and accept public source callers. The former switch and private-repository gate were removed to unblock development. Provider route eligibility and required provider credentials remain prerequisites for inference; see `SECURITY_DEBT.md` for accepted launch risks.
Agents must use authorized repository access and keep secret values out of chat, source control and artifacts.
There is no repository-local founder-only protected-path list. Agents may update `.github/workflows/**`, `.ai-org/**`, `CODEOWNERS`, repository variables and secrets settings within the authorized task scope. The `protected-paths.yml` workflow is advisory only and must not block an otherwise valid change.
Agents have authority to act without routine approval within the approved product and repository scope:
- create branches, issues, PRs; routine development and independent AI reviews continue without founder prompts;
- merge into the recorded parent when applicable automated checks pass and the change is within scope; do not wait for routine human review unless GitHub itself enforces a platform-level rule that cannot be changed through the authorized integration;
- deploy previews and production releases autonomously after exact-commit verification, independent QA/review, secret scanning, required environment checks, production smoke and rollback/disable proof; no per-release founder approval is required. Run migrations on disposable or local test databases only;
- add dependencies (checked against the project's lockfile and audit), configure any CI/workflow path, create labels; manage secrets through authorized secret controls and never reveal values.
Agents handle AI Org credential and access administration through authorized stores. Escalate paid inference and verified external gates requiring human action. Existing permissions govern production and external product repositories.
Every technical decision: decide, record one line in `governance/decisions/LOG.md`, proceed.
Every risk accepted for speed: append to `SECURITY_DEBT.md`.

Still forbidden:
- force-push or rewrite history on `main`; delete branches, repos, files or data you did not create;
- print, commit or paste secret values anywhere (chat, logs, files);
- sign up for or spend on any paid service (AI Org agents use free models only, §1C) — this is a founder decision;
- change the production Supabase project before the founder declares launch;
- expose secret values or disable the emergency stop; edit policy/workflow paths freely within the authorized task scope.

## 3. The team
| Agent | Role | Owns | Definition |
|---|---|---|---|
| Maya | AI Product Manager | Discovery, options, PRD, 2-minute summary, acceptance criteria | `org/agents/maya-ai-pm.md` |
| Arjun | AI CPTO | Roadmap, architecture, sequencing, final technical calls | `org/agents/arjun-cpto.md` |
| Iris | Product Designer | Flows, screens, UX states, prototype alignment | `org/agents/iris-design.md` |
| Kiran | AI Project Manager — Lane A | Breaks roadmap into issues, tracks Lane A | `org/agents/kiran-pjm-a.md` |
| Leela | AI Project Manager — Lane B | Breaks roadmap into issues, tracks Lane B | `org/agents/leela-pjm-b.md` |
| Dev | Coding Specialist | Implementation | `org/agents/dev-coder.md` |
| Tara | Database Specialist | Schema, migrations, RLS, data | `org/agents/tara-database.md` |
| Ravi | Integration Specialist | APIs, Supabase, Vercel, third parties | `org/agents/ravi-integration.md` |
| Quinn | QA Specialist | Test plans, automated tests, real verification | `org/agents/quinn-qa.md` |
| Rex | Code Reviewer | Independent PR review | `org/agents/rex-reviewer.md` |
| Sam | Release & DevOps | CI, merges, deployments, dashboard | `org/agents/sam-release.md` |

## 4. Lifecycle (background mode; in a live session follow §0)
Founder input → Maya: research + internal brainstorm → options to founder → founder decides
→ Maya: product docs + 2-minute summary → Arjun + Iris: roadmap, architecture, design
→ Kiran/Leela: GitHub issues labelled `ai:build` → Dev/Tara/Ravi: branch + PR
→ Quinn: tests → Rex: review → Sam: merge + Vercel preview + dashboard
→ founder tests the link → feedback goes back to Maya → loop.

**Automatic loop (`scripts/loop.mjs`, `playbooks/loop.md`)** — the founder touches only two gates:
backlog item → Maya: contract (`ai:discovery`) → Arjun locks scope and acceptance → Quinn: tests (`ai:tests` → `ai:contract`)
→ Dev builds (`ai:build`) → Quinn ↔ Dev ↔ Rex (`ai:qa`/`ai:fix`/`ai:review`) → merge into the recorded parent → release checks (`ai:release`) → exact-candidate production smoke and rollback proof → autonomous release within approved scope → founder tests and gives feedback.
→ next backlog item. `/changes <text>` at either gate sends it back. Founders' GitHub usernames live in the product's
`.ai-org/manifest.json` `governance.founders`; any listed founder's approval is sufficient there. Founders never act on
GitHub: they decide in their AI chat and the assistant posts the command for them. Agents never commit to a product's `main`.

Product documents live in the PRODUCT repo, never in this AI Org repo:
`docs/product/<feature-slug>/` → `SUMMARY.md` (≤2 min), `FLOW.md` (Mermaid), `PRD.md`, `DECISIONS.md`, `ACCEPTANCE.md`.

## 5. Labels that drive automation
`ai:discovery` `ai:plan` `ai:tests` `ai:contract` `ai:delivery` `ai:release` `ai:build` `ai:qa` `ai:fix` `ai:review` `ai:blocked` `ai:founder-decision` `ai:founder-test`

## 6. Surface rules
| Surface | GitHub write | Behaviour |
|---|---|---|
| Chat, coding and work agents | yes | Use authorized tools and repositories under the Founder Operating Charter. |
| ChatGPT conversation + authorized GitHub/Chrome integration | yes | Primary founder interface. Make repository changes only within the explicitly authorized repository scope; preserve checkpoints and evidence. |
| Legacy `claude-code-action` | no | Disabled; not a canonical execution path. |
| GitHub Actions — canonical free worker (Groq via pinned FCC adapter) | yes | Unattended inference is allowed only after `AI_ORG_PROVIDER_ELIGIBILITY` validates provider-enforced zero-charge billing, terms, exact model identity and actual adapter qualification. Missing or stale receipt pauses execution. NVIDIA remains separate supervised synthetic evaluation only. |

## 7. Evidence rule
Never say "done", "tested" or "running" without a link to a commit, PR, workflow run or test output.
Status words: planned · running · blocked(reason) · done(evidence-link).

## 7A. Quality system — applies in EVERY mode (live and background)
Quality comes from this system, not from role names. No agent and no rule above may skip it.

1. **Contract first (no routine founder approval).** Before any build, Maya writes the Feature Contract
   (`playbooks/feature-contract.md`) at `docs/product/<feature-slug>/ACCEPTANCE.md` in the product repo. Arjun validates
   technical scope and Maya locks the contract. Proceed without a founder `/approve`; escalate only a material
   strategy/business-model change or a genuinely ambiguous user outcome. For a bug, one AC describing the correct
   behaviour is enough.
2. **Tests before code, by someone else.** Quinn turns every AC into at least one end-to-end test titled with its AC ID,
   in the product's locked acceptance-test folder, in a contract PR labelled `ai:contract`. The tests must FAIL before
   the build exists (proof they test something real). The contract PR stays open, red on purpose. Dev's build PR
   targets the contract branch, not `main` (a stacked PR). Once the build PR is green and reviewed it merges into the
   contract branch; the combined contract PR is relabelled `ai:delivery` (contract-lock then proves the locked tests are
   byte-identical to the contract commit and no build commit touched them), carries the Demo Pack, goes to the founder,
   and merges to `main`.
3. **Build loop.** Dev builds in a separate build PR. Loop: change → run the full suite (unit, typecheck, lint,
   acceptance) → fix → repeat. Do not stop, ask, or report done while anything fails. Deterministic CI and the canonical worker's stage gates enforce this; the ordinary repair target is not a completion criterion. Beyond it, continue only when the canonical controller authenticates measurable reduction in unresolved findings on the unchanged contract and locked tests. Otherwise label `ai:blocked`, retain exact evidence and ask Arjun to diagnose before resuming; never weaken acceptance or replay uncertain writes.
4. **Locked goalposts.** A build PR must not add, edit or delete locked acceptance tests, skip or disable tests, or
   lower thresholds. The `contract-lock` CI check fails any build PR that does. A wrong test is fixed only through a
   new `ai:contract` PR by Quinn (test bug) or an `ai:founder-decision` (behaviour change) — never in the build PR.
5. **Independent review.** Rex reviews in a fresh context (a different model when available), against the contract,
   and actively tries to break the feature: unhappy paths, empty and error states, small screens, and side-by-side
   comparison with the prototype screens. Rex's findings go back to step 3.
6. **Definition of Done.** ALL of: (a) every AC has a passing acceptance test; (b) all existing tests, typecheck and
   lint pass in CI; (c) `contract-lock` passes; (d) Rex approved; (e) the preview deployed and was opened successfully;
   (f) the Demo Pack is posted. Anything less is `running` or `blocked(reason)`, never `done`.
7. **Founder test (not a release approval gate).** The PR description follows `.github/pull_request_template.md`: preview link,
   one line per AC with pass/fail and screenshot, decisions made alone, known gaps, and how to test in 3 steps.
   The founder receives a 2-minute summary plus the link via `ai:founder-test`, tests the real journey and gives feedback.
   Passing technical release gates does not require a separate `/approve`.
8. **Escalation rule.** Ask the founder ONLY when (a) a user-visible behaviour is needed that no AC covers, (b) an AC
   cannot be met as written, or (c) money, privacy, child safety or unrecoverable user data is affected.
   Everything else: decide, record it in the Demo Pack under "Decisions I made on my own", continue.
9. **Small slices.** One coherent feature per contract and one contract per build PR. Include every necessary acceptance criterion; split delivery only at meaningful dependency boundaries without omitting journeys.
10. **Independent QA lab (all products).** Quinn-Explore owns a product-wide lab per `playbooks/qa-charter.md`: agents generate
   persona test data, create it through the app's own APIs, run headless journeys and risk probes, and keep the scenario
   catalogue and traceability current. Founders never prepare test data. Nightly + per PR; failures open `ai:fix`.

## 8. Quality-first execution and usage limits
Read `governance/QUALITY_FIRST_DELIVERY.md` for all role deliverables and continuity rules. Founder summaries are not limits on engineering artifacts.
Background work is limited by §1C. Work in small, resumable chunks. If rate-limited:
log `paused: usage limit` to `orchestration/task-events.jsonl` and resume next window. Never fail silently.

## 9. Legacy (v1)
Older files (`AUTONOMY.md`, `AUTOMATION.md`, `CODEX_RESPONSE_STANDARD.md`, `.ai/cezar/`, `scripts/create-*.mjs`,
template-based workflows) are kept for reference. Where they conflict with this file, this file wins.


## Founder-approved Parent Plus synthetic pilot exception — 1 December 2026

The founder has explicitly authorized one manual, owner-only synthetic E2E pilot for the parent-side unread inbox in the public appsworld2027/Parent-plus- repository, at one exact MM/development SHA. This narrow exception supersedes the general Parent Plus access restriction only for that feature and run. Use public source and synthetic fixtures only. No production systems, customer/child data, production credentials, hosted database, migrations, deployment or release. The AI Org model worker has no GitHub token, product-repository write authority, shell or network; it emits a patch artifact only. The ChatGPT GitHub controller alone may apply the reviewed artifact through a separate feature branch and PR. General Parent Plus execution and all background/public callers remain disabled. The manual pilot uses the existing multi-provider free router, Kilo :free model catalogue, native tool-call smoke and isolated adapter receipt; no paid fallback or retries.
