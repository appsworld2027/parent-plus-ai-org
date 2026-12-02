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

The canonical worker's read-only synthetic path is now provider-neutral. It consumes a current `AI_ORG_PROVIDER_ELIGIBILITY` receipt containing arbitrary provider/model routes, checks required credentials exclusively from the generic `AI_ORG_PROVIDER_CREDENTIALS` JSON secret; the canonical worker has no Groq-specific secret or environment variable, resolves user stage/role preferences, user task-class preferences and receipt-ranked eligible routes before legacy bootstrap preferences, and passes the selected route to the Free Claude Code custom-provider adapter. It writes a private mode-0600 FCC configuration, performs an actual local `/v1/messages` tool-call preflight, and does not pass provider credentials into the agent process. The FCC 6.19.56 wheel is SHA-256 pinned to `aa8f616be3fa899eb2bb3fb7413921194c07cdf0f5601145381b3b3afe3b791f`; the workflow verifies the downloaded wheel bytes before installation.

The same zero-charge, terms/data, exact-identity, native tool-call and independent actual-adapter evidence standard applies to every provider. There is no provider or model allowlist. The worker code path is not yet live-qualified against a current generic receipt. Historical Parent Plus Pilot #8/#9 Kilo tool probes used the direct Kilo transport, not Free Claude Code; do not treat those receipts as FCC adapter qualification. The current runtime adapter supports OpenAI Chat, OpenAI Responses and Anthropic Messages formats. Other adapter implementations require their own pinned integration and qualification; that is an adapter capability boundary, not a provider/model allowlist.

Important remaining boundary: standard tool-enabled execution remains held because the controller and agent write credentials/workspace are not yet independently isolated. The provider-neutral path can only be used by the existing read-only synthetic workflow until that separate execution boundary is proven. A successful read-only provider probe is not proof of autonomous Parent Plus feature delivery.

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

## Current model-selection behavior and honest limits

The agent role-card `model` field is a reasoning-effort tier (deep/careful/standard/light), not a provider or model ID. Generated subagents use `model: inherit`; the selected runtime route is inherited rather than fixed in each role card.

The canonical router supports:
- exact per-stage and per-role model preferences, including ordered arrays;
- task-class preferences for product reasoning, architecture, design, database, integration, coding, debugging, test authoring, QA and review;
- automatic selection among the exact provider/model/adapter routes in the current eligibility receipt, ordered by its owner-supplied `preferenceRank`;
- pre-execution failover only, subject to the provider's zero-charge receipt, credential and adapter preflight;
- an explicit no-switch mode (`enabled:false`);
- a distinct model-family requirement for independent review, using the exact actual builder route supplied through `builderModel`.

The default model selection is no longer Groq. The canonical worker does not expose `GROQ_API_KEY`, `ENGINE_GROQ` or a Groq-only provider fallback. The generic credential map is the only credential path. Without a current receipt containing exact qualified route metadata, the router pauses.

**Important limitation:** this is preference- and eligibility-driven selection, not yet an empirically scored model recommender. `preferenceRank` is supplied by the owner/receipt and is not a measured task-quality score. The repository has not yet admitted the 33 role-qualification runs as trusted evidence (0/33 at the current checkpoint). Until trusted model-by-task results exist, AI Org must not claim that it automatically knows which model is best for a given task. It can apply user preferences and choose among eligible, ranked routes; model-quality scoring remains a qualification dependency.

**Reviewer limitation:** `builderModel` must identify the exact route that actually performed the current feature's build. If the builder fell back to another route, the configured value must be updated to that actual route before independent review. Missing or ineligible builder identity causes review to pause.

**Execution limitation:** provider-neutral route selection is wired into the read-only synthetic worker. Standard tool-enabled execution remains held pending independently verified controller/write-credential isolation. Thus model flexibility is implemented in the router but not yet proven in standard autonomous product delivery.
