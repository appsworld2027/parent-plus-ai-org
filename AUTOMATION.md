# Automated AI organization operations

## Current execution guard — 30 November 2026

- The canonical read-only synthetic worker can use any provider/model in a current `AI_ORG_PROVIDER_ELIGIBILITY` receipt after zero-charge billing, terms/data permission, exact model identity, native tool-call and independent actual-adapter qualification. Provider/model preferences are advisory, not allowlists.
- API-key presence, a free-model label or a successful API probe is not proof of zero-charge billing. Missing, expired, invalid or unknown receipt means the worker pauses before inference.
- Use authorized tools across chat, coding and work agents. AI Org inference uses qualified free routes. Use Cezar dry runs to validate workflows and qualify the live free route before enabling it. Superpowers stage methods are enforced for applicable stages.
- The current worker adapter is Free Claude Code 6.19.56 with a pinned wheel digest. It supports OpenAI Chat, OpenAI Responses and Anthropic Messages custom-provider formats. Other adapter types need their own independently pinned integration; that is an adapter capability boundary, not a provider/model ban.


## Mental model

Founder or GitHub event → AI Org GitHub Actions orchestration → isolated worktree
→ named role agent through FCC on the best qualified zero-charge provider/model for its role → deterministic checks
→ independent QA on a different model family → pull request and verified release gate.

## Installation

Requirements: Node 22+, Python 3.11+, Git, GitHub Actions access and a current `AI_ORG_PROVIDER_ELIGIBILITY` receipt. If a route requires authentication, store provider credentials in the `AI_ORG_PROVIDER_CREDENTIALS` Actions secret as a JSON object mapping provider IDs to API keys. No-auth routes such as the Kilo free gateway need no key. The receipt must prove provider-enforced zero-charge billing, current terms/data permission, exact model identity, native tool calling and actual pinned-adapter qualification. Missing/expired/invalid evidence or missing required credentials pauses inference. Paid inference and paid fallback are prohibited.

```bash
npm ci --ignore-scripts --no-audit --no-fund
npm run ai:verify
```

The Free Claude Code adapter is pinned to `free-claude-code==6.19.56` and the workflow verifies its exact wheel SHA-256 before installation. Superpowers is installed as 15 vendored
repository-local skills under `.ai/skills/superpowers`; its exact upstream version,
commit and MIT license are under `third_party/superpowers`.

## Safe proof of concept

```bash
npm run ai:pilot
```

This uses Cezar's mock agent, creates an isolated worktree, runs the one-team
workflow, executes both quality gates and records mock usage without model spend.

## Legacy cockpit (live route blocked; dry-run only)

```bash
npm run ai:dry-run
```

The cockpit binds to loopback by default. Do not expose it publicly: Cezar has no
built-in authentication. For remote use, place it behind an authenticated HTTPS
reverse proxy and approve that infrastructure separately.

The Cezar templates use the non-Codex `claude` runner identifier for zero-spend mock/dry-run fixtures only. The live `ai:init`, `ai:cockpit` and `ai:automations:import` entry points fail closed until an owner-reviewed free-only adapter and independent synthetic qualification are available. Do not invoke `cezar-run` directly to bypass this boundary. Mock workflows are not evidence of live Cezar execution. GitHub Actions owns live dispatch and recovery.

## Historical Cezar dry-run workflows

- `one-team-delivery`: PM → Database → Integration → TDD Coding → checks → QA → gate.
- `two-team-delivery`: CPTO dispatches at most two PM teams and requires cross-team QA.
- `pr-independent-qa`: checks a new PR head without modifying or merging it. Its
  gate recognizes the Parent Plus pilot test, then a project's `npm run check`,
  then `npm run ai:verify`, and fails closed when none exists.
- `daily-founder-report`: reports delivery, decisions, quality, usage and missing data.

## Historical portable automations (disabled)

- Daily founder report at 09:00 in the cockpit timezone.
- Independent QA for future newly opened pull requests, polling every five minutes.

The PR automation excludes `skip-ai-qa`, rejects fork heads, works in an isolated
worktree and never merges. Existing PRs are not launched when it is enabled because
Cezar establishes a current-time baseline.

## Cost and autonomy boundaries

- Start with `one-team-delivery`; use `two-team-delivery` only for separable modules.
- Two-team dispatch is capped at two PM child tasks by organization policy.
- Cezar reports tokens/cost exposed by the runner; missing data remains explicit.
- No automatic merge, production deployment, purchase, credential change or
  destructive migration is permitted.
- Material founder conflicts block only affected work and go to Ankit and Manu.
