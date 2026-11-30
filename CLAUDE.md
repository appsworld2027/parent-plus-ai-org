# Free Claude Code adapter entry point — AppsWorld AI Organization

@AGENTS.md

## Runtime boundary

- This file is loaded only by the pinned Free Claude Code compatibility adapter in GitHub Actions, after the worker validates a current provider-enforced zero-charge eligibility receipt.
- Do not use native Claude subscriptions, Anthropic API keys, Codex, ChatGPT Work or paid fallbacks.
- `scripts/agent-router.mjs` and `governance/AUTONOMY_POLICY.json` select the provider and exact free model. Role files carry reasoning tiers only. Generated subagents use `model: inherit` and must never override the approved route.
- GitHub Actions owns stage transitions, tool permissions, branch writes and reporting. Never bypass those controls or attempt GitHub writes in read-only mode.
- `AGENTS.md` and the Founder Operating Charter are authoritative. This file adds no separate execution authority.
