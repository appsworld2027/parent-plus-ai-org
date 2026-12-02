# Free-model routing (generated)

Generated from AUTONOMY_POLICY.json. Do not edit manually; run npm run ai:policy:docs.
Configured routes are not proof of provider availability, free entitlement or model qualification.

| Setting | Authority |
|---|---|
| Allowed engines | free |
| Legacy ordinary builder preference | groq/openai/gpt-oss-120b |
| Legacy independent reviewer preference | groq/qwen/qwen3.8-27b |
| Supervised synthetic evaluation builders | nvidia/nvidia/nemotron-3-ultra-550b-a55b, groq/openai/gpt-oss-120b |
| Legacy NVIDIA runtime mode | supervised-synthetic-evaluation-only |
| Legacy NVIDIA reviewer route enabled | false |
| Distinct reviewer model family | true |
| Subscription authentication | false |
| Provider eligibility | true via AI_ORG_PROVIDER_ELIGIBILITY (provider-enforced-no-charge; missing/expired/invalid → pause) |
| Provider selection | provider-agnostic |
| Provider allowlist | none |
| Model allowlist | none |
| Provider/model discovery | providers=true; models=true |
| Preferences | advisory=true |
| Free-route fallback | any-qualified-zero-charge-route |
| Adapter qualification | required=true; tool calling=true |
| Paid inference | allowed=false; paid fallback=false |
| Runtime migration | provider-neutral-readonly-worker-wired-live-route-qualification-pending-standard-tool-isolation-pending |
| Paid fallback | false |
| Quota exhaustion | pause-or-approved-free-fallback-only |
| Legacy bootstrap candidates (advisory only) | groq, nvidia, opencode, openrouter, kilo (not an allowlist; zero-charge eligibility required) |
| Legacy builder preference chain | groq/openai/gpt-oss-120b → nvidia/nvidia/nemotron-3-ultra-550b-a55b → opencode/deepseek-v4.1-flash-free → openrouter/google/gemma-4-31b-it:free → kilo/nvidia/nemotron-3.5-super-vl:free → groq/openai/gpt-oss-20b |
| Legacy reviewer preference chain | groq/qwen/qwen3.8-27b → nvidia/mistralai/mistral-large-4-1t-a52b → openrouter/baidu/ernie-5.5-flash-preview:free → openrouter/google/gemma-4-26b-a4b-it:free → kilo/baidu/ernie-5.5-flash-preview:free |

GitHub Actions is the canonical unattended orchestrator. Studio model recommendations are advisory.

## Canonical runtime selection (2 December 2026)

The Groq entries above are retained as **legacy bootstrap preferences only** for historical/supervised compatibility. They are not the canonical worker's default provider or model. The canonical worker has no Groq-specific secret, environment variable or default provider availability.

Canonical routing requires a current exact provider/model/adapter eligibility receipt. It applies user stage/role preferences, then task-class preferences, then owner-supplied route ranking from that receipt. Legacy bootstrap preferences are considered only after eligible receipt routes. With no current receipt, the worker pauses rather than selecting Groq or another model by default.

The model field in the 11 agent role cards describes reasoning effort; it is not a model/provider ID. The generated agent subagents inherit the selected runtime model.

This routing is not yet empirically quality-scored by task. The current route ranking is preference/receipt based; trusted role qualification is still required before AI Org can claim that it automatically selects the best-performing model for every task.
