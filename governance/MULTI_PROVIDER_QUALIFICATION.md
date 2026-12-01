# Multi-provider free-model qualification

**Status: candidate qualification in progress. No provider listed here is automatically admitted to unattended execution.**

The founder requirement is a genuinely multi-provider organization: Groq must not be a single point of failure. The AI Org already has a deterministic provider selector and exact-model receipt validator. This document defines the provider-specific rules and the evidence needed before any route becomes eligible.

## Provider matrix

| Provider | Candidate model(s) | Access and cost rule | Required adapter |
|---|---|---|---|
| Groq | GPT-OSS 120B builder; Qwen 3.8 27B reviewer | Free tier only; no Developer upgrade, paid usage, credits or paid fallback | Pinned Free Claude Code adapter |
| NVIDIA NIM | `nvidia/nemotron-3.5-lightning-30b-a3b` | NVIDIA Developer free endpoint; supervised synthetic evaluation only; trial terms and account entitlement must be checked | Pinned Free Claude Code/custom-provider adapter |
| Kilo Gateway | `nvidia/nemotron-3.5-super-vl:free`; `baidu/ernie-5.5-flash-preview:free` | Exact `:free` IDs only; anonymous free access is documented; no `kilo-auto/free` or paid models | Pinned Free Claude Code/custom-provider adapter |
| OpenRouter | `google/gemma-4-31b-it:free`; `baidu/ernie-5.5-flash-preview:free` | Exact `:free` IDs only; verify both input/output catalog prices are zero; do not buy credits to increase quota | Pinned Free Claude Code/custom-provider adapter |
| OpenCode | `opencode/deepseek-v4.1-flash-free`; `opencode/nemotron-3.5-lightning-free`; `opencode/mimo-v2.6-flash-free` | Free models are available only through the OpenCode client; generic inference API calls return HTTP 403. Verify cost is zero and billing source is `free` for every run | Pinned OpenCode CLI, not a generic API proxy |
| Local Ollama | Exact local models to be selected after hardware check | No hosted inference bill, but hardware, memory and runtime costs still apply | Native Ollama client |

## Provider-specific safeguards

### NVIDIA NIM / Nemotron

Use only the official NVIDIA-hosted free API-catalog endpoint `https://integrate.api.nvidia.com/v1` and the exact model ID `nvidia/nemotron-3.5-lightning-30b-a3b`. NVIDIA documents this as a free endpoint and explicitly lists function calling as supported. The NVIDIA Developer Program is for prototyping, research, development and testing; it is not production authorization.

The free trial terms and data-handling conditions apply. Send synthetic prompts only. Never send source code, secrets, personal information, parent/child information or customer data. No paid partner endpoint, credits, subscription or production use is permitted.

### Kilo Gateway

Use `https://ai-gateway.kilo.ai/api/v1`. Kilo documents anonymous access to free models, limited to 200 requests per hour per IP. Before each request, query the live model catalogue and require an exact allowlisted model ID ending in `:free`, with both input and output prices equal to zero. The smoke probe does not send an Authorization header.

Do not use `kilo-auto/free` or any other dynamic alias: it can change the underlying model and may route to providers with different data-handling terms. If a model is absent, priced above zero, rate-limited or fails tool calling, pause; do not substitute a paid model.

### OpenRouter

Use `https://openrouter.ai/api/v1` and exact `:free` model IDs only. The official free-model policy currently documents 20 requests per minute and 50 requests per day for free variants. The higher daily allowance requires buying credits; that is explicitly prohibited for this project. Verify live catalogue pricing is zero for both input and output before every smoke request. Never use `openrouter/free` because it dynamically selects the underlying model.

### OpenCode

Use OpenCode's own CLI and its built-in `opencode` provider. OpenCode's free-tier chat models are not available through generic API clients; the inference API returns HTTP 403 outside the OpenCode client. Pin the CLI version and exact model ID. Require the CLI's usage record to show `cost: 0` and `billing_source: free`; any balance, Go subscription, paid model, paid fallback or auto-recharge disqualifies the route. The CLI adapter is separate from the Free Claude Code adapter.

## Qualification sequence

Each provider/model must independently pass all of the following:

1. **Entitlement and terms:** verify the actual account tier, no-charge entitlement, data terms, quotas, region and expiry. A model name, free label or API key is not proof.
2. **Native tool-call smoke:** exact model identity, one required `report_ready` tool call, exact arguments, token usage, bounded response and a sanitized evidence receipt.
3. **Agent-adapter smoke:** the actual pinned coding-agent adapter must execute a fixed synthetic tool task. A native API call alone is not an agent-adapter qualification.
4. **Independent review:** builder and reviewer must be different model families; reviewer tool-use and review quality must pass the same evidence standard.
5. **Role qualification:** complete the relevant 33-case synthetic role programme and independent grade. No synthetic fixture or routing unit test is live agent evidence.
6. **Runtime admission:** only then may the owner issue a short-lived provider receipt. Missing, expired, ambiguous or rate-limited providers are skipped; if no eligible free route remains, the worker pauses.

## Current implementation boundary

- `governance/AUTONOMY_POLICY.json` is the model-candidate catalogue; it is not runtime proof.
- `chooseMultiProviderFreeRoute` and its deterministic tests prove selector behavior only.
- The canonical unattended worker is still Groq-only and does not yet consume a multi-provider eligibility receipt.
- The worker's standard tool-enabled execution boundary remains held. This provider smoke workflow is manual, owner-only, main-branch-only and synthetic-only.
- A passing native smoke does **not** qualify the FCC/OpenCode adapter, admit an agent role, enable unattended execution or authorize production.

## Manual GitHub Actions secrets

- `NVIDIA_NIM_API_KEY`: existing NVIDIA Developer Program key for the free API-catalog endpoint.
- `OPEN_ROUTER_KEY`: existing OpenRouter key for exact `:free` variants; do not add credits.
- Kilo: no key is used by the anonymous free-model smoke.
- OpenCode: a separate Console/CLI credential is required; do not create it if the account flow requires credits, paid subscription or a payment method until the free-only path is independently confirmed.

Never put credentials in issues, pull requests, artifacts or chat. Store them only as repository Actions secrets.

## Groq account confirmation required before its existing smoke can run

The repository currently has the secret names `AI_ORG_GROQ_QUALIFICATION_KEY` and `GROQ_API_KEY`; their values are not readable and must never be exposed. The owner-created `AI_ORG_SMOKE_ADMISSION` variable is provisional. The admission validator now requires explicit owner assertions `accountTier: "Free"`, `freeTierConfirmed: true`, `paidUpgrade: false` and `autoRecharge: false`. Until those fields are present and correct, the Groq smoke fails closed before any inference. The Groq console's Developer tier is pay-as-you-go; do not upgrade or add payment details for this pilot.


## Native smoke evidence (1 Dec 2026)

| Provider/model | Result | What it proves | What it does not prove |
|---|---|---|---|
| Kilo / `baidu/ernie-5.5-flash-preview:free` | PASS | Exact model identity; zero input/output price in the live Kilo catalogue; one required tool call; 195 tokens | FCC/OpenCode adapter, role quality or unattended admission |
| NVIDIA direct / `nvidia/nemotron-3.5-lightning-30b-a3b` | PASS | Exact model identity; one required tool call; 388 tokens on the official free developer endpoint | Account entitlement/billing status, data terms acceptance, FCC adapter or role quality |
| OpenRouter / `google/gemma-4-31b-it:free`; `baidu/ernie-5.5-flash-preview:free` | BLOCKED | Both exact candidates passed live zero-price catalogue checks | Both inference requests returned HTTP 429; no tool-call evidence. No retry or credit purchase was attempted |
| Kilo / `nvidia/nemotron-3.5-super-vl:free` | CANDIDATE | Official Kilo model page reports $0 input/output, function calling and tool choice | Not yet passed this repository's live native smoke; keep disabled in FCC adapter until it does |

Evidence sources:
- Kilo live catalogue/API: https://kilo.ai/docs/gateway/models-and-providers
- Kilo anonymous free access and rate limits: https://kilo.ai/docs/gateway/authentication
- Kilo Nemotron 3.5 Super VL model ID and tool support: https://kilo.ai/models/nvidia-nemotron-3-5-super-vl-free
- Kilo free model data-handling warnings for NVIDIA trial endpoints: https://kilo.ai/docs/getting-started/using-kilo-for-free
