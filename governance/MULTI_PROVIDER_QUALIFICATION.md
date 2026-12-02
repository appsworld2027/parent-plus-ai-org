# Multi-provider free-model qualification

**Policy: provider-agnostic and free-only.** The providers and model IDs in this document are discovery examples, not an allowlist. AI Org may discover and qualify any provider/model. The only model-use prohibition is paid inference, including paid APIs, subscriptions, credits, automatic upgrades and paid fallback.

A model name, `:free` suffix, API key or successful HTTP response does not prove zero cost. Every provider/model/adapter route needs current evidence for provider-enforced zero-charge entitlement, permitted terms/data, exact upstream identity, native tool calling and a separate actual-adapter qualification. Qualification is an evidence gate applied equally to every route, not a provider restriction.

## Provider discovery examples

| Provider / route | Discovery examples | Qualification considerations |
|---|---|---|
| Groq | GPT-OSS and Qwen free-tier variants | Verify actual free account entitlement, rate limits, exact model identity and no paid overage/upgrade |
| NVIDIA NIM | Nemotron free developer endpoints | Verify account entitlement and trial terms; synthetic-only if provider terms require it; no paid endpoint or credits |
| Kilo Gateway | Nemotron and ERNIE free variants | Use `https://ai-gateway.kilo.ai/api/v1`; query live catalogue and verify exact model and zero input/output price; anonymous free access currently documented |
| OpenRouter | Any model whose live catalogue confirms zero input and output prices | Use `https://openrouter.ai/api/v1`; no credits or paid quota expansion; do not use dynamic aliases that can change upstream identity |
| OpenCode | Free models available through OpenCode's own CLI | Current FCC custom-provider worker does not support CLI-only routes; implement and qualify a pinned OpenCode CLI adapter before use |
| Local Ollama | Any locally hosted model appropriate to available hardware | Current worker adapter requires public HTTPS; a local Ollama adapter, resource accounting and qualification are separate implementation work |
| Other providers | Any newly discovered free provider/model | May be added without changing a provider/model allowlist when its endpoint format and exact route pass the same qualification contract |

The current provider-neutral FCC worker adapter supports public HTTPS endpoints using OpenAI Chat Completions, OpenAI Responses or Anthropic Messages formats. A provider that exposes a different interface requires a separate pinned adapter implementation. This is a technical adapter capability boundary, not a policy ban on that provider or its models.

## Provider-specific notes

### Kilo Gateway

Use `https://ai-gateway.kilo.ai/api/v1`. Kilo documents anonymous access to free models, limited to 200 requests per hour per IP. Before qualification, query the live model catalogue and verify the exact model's input and output prices are both zero. Existing `:free` model IDs are examples, not a permanent allowlist requirement. Do not use `kilo-auto/free` or another dynamic alias because it can change the underlying model and data-handling terms. The current Kilo native adapter sends no Authorization header.

### OpenRouter

Use `https://openrouter.ai/api/v1`. Verify live input and output pricing is zero for the exact model before each qualification. Do not buy credits to increase quota, and do not use `openrouter/free` because it dynamically selects the upstream model. Existing `:free` IDs are examples, not an exclusive allowlist.

### NVIDIA NIM

Use the official endpoint and exact model identifier observed in the qualification receipt. Verify account entitlement and current data terms. If the account or provider terms permit only synthetic development/evaluation, keep the route limited to that data class; do not treat the provider as globally forbidden or silently expand its data scope. Never use a paid partner endpoint or paid credits.

### OpenCode and local models

OpenCode CLI-only models and local Ollama routes need their own pinned adapters and qualification paths. Do not pretend that an FCC custom-provider config can execute a CLI-only or local transport. Once an adapter exists, any model may be evaluated under the same zero-charge and data-permission rules.

## Qualification sequence

Each provider/model/adapter must independently pass:

1. **Entitlement and terms:** verify the actual account tier, provider-enforced no-charge entitlement, paid-overage behavior, data terms, quota, region and expiry. A free label or key is not proof.
2. **Native tool-call smoke:** observe the exact upstream model identity, one required `report_ready` tool call, exact arguments, bounded response, usage and sanitized evidence.
3. **Actual adapter smoke:** run a fixed synthetic tool task through the exact pinned adapter used by the worker. A native API call alone does not qualify the agent adapter.
4. **Independent review:** builder and reviewer use different model families when an eligible alternative exists. Record when independent review is unavailable; do not claim it passed.
5. **Role qualification:** complete the relevant synthetic role programme and independent grade. Unit tests and synthetic fixtures are not live agent evidence.
6. **Runtime admission:** only then may the owner issue a short-lived `AI_ORG_PROVIDER_ELIGIBILITY` receipt. Missing, expired, ambiguous or rate-limited routes are skipped. If no eligible free route remains, pause.

The worker receipt binds each route to: provider ID, exact model ID, public HTTPS base URL, supported API format, `free-claude-code@6.19.56`, exact FCC wheel SHA-256, explicit auth requirement, zero-charge and terms assertions, model family, native run/receipt, actual adapter run/receipt, and expiry. The current FCC wheel SHA-256 is `aa8f616be3fa899eb2bb3fb7413921194c07cdf0f5601145381b3b3afe3b791f`.

## Current implementation boundary

- `governance/AUTONOMY_POLICY.json` stores preferred model routes; these are advisory, not runtime proof or an allowlist.
- The router and eligibility validator accept arbitrary provider/model IDs when current route evidence and required credentials exist.
- The canonical read-only synthetic worker resolves any qualified route, builds a private FCC custom-provider configuration, verifies the exact pinned FCC wheel and performs a local adapter tool-call preflight.
- `AI_ORG_PROVIDER_CREDENTIALS` is an optional Actions secret containing a JSON object from provider ID to API key. No-auth routes omit credentials. The full credential map is held only in a private controller file and is removed before FCC starts; the agent receives no provider credentials.
- The current worker adapter supports OpenAI Chat, OpenAI Responses and Anthropic Messages over public HTTPS. Other adapters (including OpenCode CLI-only and local Ollama) need separate pinned implementations.
- Standard tool-enabled execution remains held until controller and write-credential isolation are independently verified. Read-only provider qualification is not proof of autonomous Parent Plus feature delivery.
- No provider/model substitution may bypass qualification. No paid inference, paid fallback, subscription login, automatic upgrade or credit purchase is permitted.

## Manual smoke workflow credentials

The existing owner-triggered diagnostic workflow has separate provider-specific modes and secrets for its native smoke. These are implementation details of that diagnostic workflow, not the global model policy. The canonical worker uses the generic `AI_ORG_PROVIDER_CREDENTIALS` secret map instead.

- NVIDIA diagnostic mode may use the existing NVIDIA developer key only where the verified free entitlement and data terms permit.
- OpenRouter diagnostic mode may use its existing key only for exact zero-priced models; do not add credits.
- Kilo's anonymous free-model smoke uses no API key.
- OpenCode CLI credentials are not to be created if the account flow requires payment, credits or a paid subscription.

Never put credentials in issues, pull requests, artifacts or chat. Store them only as repository Actions secrets.

## Historical native smoke evidence (1 December 2026 UTC)

| Provider/model | Result | What it proves | What it does not prove |
|---|---|---|---|
| Kilo / `baidu/ernie-5.5-flash-preview:free` | PASS | Exact model identity; zero input/output price in the live Kilo catalogue; one required tool call; 205 tokens | FCC/OpenCode adapter, role quality or unattended admission |
| NVIDIA direct / `nvidia/nemotron-3.5-lightning-30b-a3b` | PASS | Exact model identity; one required tool call; 388 tokens on the official free developer endpoint | Account entitlement/billing status, data terms acceptance, FCC adapter or role quality |
| OpenRouter / `google/gemma-4-31b-it:free`; `baidu/ernie-5.5-flash-preview:free` | BLOCKED | Both exact candidates passed live zero-price catalogue checks | Both inference requests returned HTTP 429; no tool-call evidence. No retry or credit purchase was attempted |
| Kilo / `nvidia/nemotron-3.5-super-vl:free` | PASS | Exact model identity; zero input/output price in the live Kilo catalogue; one required tool call; 407 tokens | FCC/OpenCode adapter, role quality or unattended admission |

The later bounded Course Pilot #8 recorded successful Kilo native smoke and direct Kilo transport tool probes; these were not Free Claude Code (FCC) adapter qualification. Its full pilot did not complete: Iris exceeded the session context budget. Pilot #9 repeated native/direct Kilo probes; the ERNIE reviewer route returned HTTP 429 before feature work. Preserve both runs as Kilo-specific transport evidence, not FCC qualification or successful feature delivery.

## Historical provider evidence references

- Kilo live catalogue/API: https://kilo.ai/docs/gateway/models-and-providers
- Kilo anonymous free access and rate limits: https://kilo.ai/docs/gateway/authentication
- Kilo Nemotron 3.5 Super VL model ID and tool support: https://kilo.ai/models/nvidia-nemotron-3-5-super-vl-free
- Kilo free model data-handling warnings for NVIDIA trial endpoints: https://kilo.ai/docs/getting-started/using-kilo-for-free

## Read-only candidate discovery and current pricing gate

Discovery is separate from admission and inference. `node scripts/free-model-catalog.mjs kilo` and `node scripts/free-model-catalog.mjs openrouter` query only fixed public anonymous catalogues, do not use credentials, refuse redirects, and enumerate any exact `:free` candidate with uniquely advertised zero text prices. The original owner-approved native smoke defaults remain bounded; finding an additional candidate does not silently expand the authorized model dispatch. A newly discovered candidate still needs verified terms, account/entitlement, exact upstream identity, native and pinned adapter evidence, and an appropriately scoped owner receipt before qualification.

The native smoke and canonical explicit Kilo/OpenRouter qualification preflight now reject duplicate model rows, coerced or malformed zero values, nonzero advertised per-request/reasoning/text-cache prices, and explicitly contradictory tool support. Unlisted tool parameters remain unknown rather than verified. Catalog pricing does not assert per-attempt provider billing; preserve client-reported usage and billing uncertainty until independent evidence is available. Do not substitute paid credits, keys on anonymous Kilo routes, or dynamic model aliases.

The OpenRouter preflight also binds the exact official endpoint and static `:free` model identifier, then checks its anonymous public catalog without forwarding the inference credential. This does not authorize an OpenRouter model, grant credits, or enable unattended execution.
