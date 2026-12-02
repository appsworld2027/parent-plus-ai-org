# Provider-agnostic free-model routing

## Founder decision

AI Org may discover, evaluate and use any genuinely free model from any provider. There is no provider allowlist or model allowlist. Preferred models and providers are advisory starting points only.

The only model-use prohibition is paid inference: no paid API calls, paid subscriptions, paid credits, automatic upgrades, paid fallback or purchase.

## Selection behavior

1. Discover providers, models and compatible adapters continuously.
2. Evaluate candidates on the actual AI Org work classes: product reasoning, architecture, coding, debugging, test authoring, tool calling, independent review, latency, reliability and context limits.
3. Select the strongest suitable qualified free route for each role and task. Do not assume one model is best for every task.
4. Keep preferred routes and ranked fallbacks, but never let a preference become a provider/model allowlist.
5. When a route is unavailable, rate-limited or degraded, try the next qualified zero-charge route. Do not automatically replay work after a possible partial write.
6. Prefer a different model family for independent QA/review. Record when no qualified independent family is available.

## Qualification is evidence, not an allowlist

A route is eligible only when its current evidence identifies the provider, exact upstream model, API/adapter format and immutable adapter version; proves zero-charge entitlement and no paid fallback/upgrade; records applicable provider terms and data permission; and includes a separate successful native tool-call qualification and actual-adapter qualification. Receipts expire and must be renewed.

These checks do not privilege a provider. The same standard applies to Groq, NVIDIA, DeepSeek, OpenRouter, Kilo, OpenCode, new providers and any future route. A provider or model absent from today's catalogue can be discovered and qualified without changing a hard-coded allowlist.

No credentials may enter the model process, prompt, logs or artifacts. Provider credentials remain isolated in the adapter/controller boundary. Do not send secrets, production credentials, customer data or child personal data to hosted models.

## Current implementation status

The current unattended GitHub worker is still a legacy Groq-only runtime. This is an implementation migration gap, not the founder's model policy. The current route must remain fail-closed until the provider-neutral adapter path can load a qualified route, keep credentials isolated, verify exact upstream identity and tool calling, and pass the existing execution-isolation and quality tests.

A first provider-neutral adapter foundation now exists in `scripts/provider-adapter.mjs`. It builds Free Claude Code custom-provider definitions for any provider ID and exact model ID using the supported OpenAI Chat, OpenAI Responses or Anthropic Messages formats; it requires a pinned adapter artifact, zero-charge/terms/identity/tool-call/adapter evidence, keeps credentials in the private adapter configuration, and disables adapter-level provider retries. This helper is not yet wired into the unattended worker. The next engineering milestone is to replace the worker's provider-specific environment and routing branches with this adapter contract, then qualify at least one non-Groq route end to end. Do not claim provider independence merely because the policy or router catalogue is updated.

## Acceptance criteria

- No fixed provider or model allowlist in canonical policy or runtime selection.
- Preferred routes are advisory and can be displaced by a better qualified free route.
- Any provider can be registered through an adapter contract without changing router source code.
- The worker can safely resolve credentials for the selected provider without exposing them to the agent.
- Native and actual-adapter receipts are separate, exact-model-bound, time-limited and zero-charge.
- Builder/reviewer family separation is enforced where independent review is required.
- Paid inference and paid fallback remain impossible.
- CI covers arbitrary provider IDs, arbitrary model IDs, custom adapters, invalid/expired receipts, paid routes, missing credentials, tool-call failures, quota fallback and secret isolation.
- End-to-end proof uses synthetic data and records exact commit, model, adapter, usage, cost evidence, logs and CI.
