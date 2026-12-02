# Provider eligibility receipt schema for the canonical worker

The canonical worker accepts the generic schema `ai-org-multi-provider-eligibility/v1`. There is no provider or model allowlist. The receipt is an owner-attested, expiring record of the exact provider/model/adapter routes that have already passed the required evidence gates. It is not a way to approve a model by name alone.

The repository Actions variable is `AI_ORG_PROVIDER_ELIGIBILITY`. Do not put API keys in this variable.

## Required top-level shape

```json
{
  "schema": "ai-org-multi-provider-eligibility/v1",
  "verifiedAt": "2026-12-02T00:00:00.000Z",
  "expiresAt": "2026-12-16T00:00:00.000Z",
  "providers": [
    {
      "provider": "example-provider",
      "billingGuard": "provider-enforced-no-charge",
      "paidFallback": false,
      "termsVerified": true,
      "billingEvidence": "https://provider.example/pricing",
      "termsEvidence": "https://provider.example/terms",
      "verifiedAt": "2026-12-02T00:00:00.000Z",
      "expiresAt": "2026-12-16T00:00:00.000Z",
      "nativeRun": "https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/REPLACE_NATIVE_RUN",
      "receiptSha256": "REPLACE_WITH_SHA256_OF_NATIVE_EVIDENCE",
      "routes": [
        {
          "id": "example-provider/vendor/exact-model-id",
          "observedIdentity": "vendor/exact-model-id",
          "modelFamily": "vendor-family",
          "baseUrl": "https://api.provider.example/v1",
          "apiFormat": "openai_chat",
          "apiKeyRequired": true,
          "zeroChargeVerified": true,
          "termsVerified": true,
          "toolCallingQualified": true,
          "toolArtifactVerified": true,
          "syntheticQualificationPassed": true,
          "adapter": "free-claude-code@6.19.56",
          "adapterArtifactSha256": "aa8f616be3fa899eb2bb3fb7413921194c07cdf0f5601145381b3b3afe3b791f",
          "adapterQualified": true,
          "adapterObservedIdentity": "vendor/exact-model-id",
          "run": "https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/REPLACE_NATIVE_RUN",
          "receiptSha256": "REPLACE_WITH_SHA256_OF_ROUTE_NATIVE_RECEIPT",
          "adapterRun": "https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/REPLACE_ADAPTER_RUN",
          "adapterReceiptSha256": "REPLACE_WITH_SHA256_OF_ADAPTER_RECEIPT"
        }
      ]
    }
  ]
}
```

This is a structural example only. Every `REPLACE_...` value must be replaced by real evidence. Do not paste this example unchanged into Actions variables.

## Route requirements

- `id` is `provider/model-id` and must bind the exact observed upstream model identity.
- `baseUrl` must be a public HTTPS endpoint without credentials, query string or fragment.
- `apiFormat` must be one of `openai_chat`, `openai_responses` or `anthropic_messages` for the current FCC adapter.
- `apiKeyRequired` is explicit. If true, the provider credential must be supplied in the `AI_ORG_PROVIDER_CREDENTIALS` Actions secret. If false, no credential is sent.
- `zeroChargeVerified` and provider-level `billingGuard` must prove that this exact route is provider-enforced zero-charge. A free label, temporary credit, trial balance, or ability to call the endpoint does not prove this.
- `termsVerified`, `billingEvidence` and `termsEvidence` must support the data class used. If the provider permits synthetic data only, the route must remain synthetic-only.
- `modelFamily` must identify the actual model family so the router can select a different family for independent review.
- `toolCallingQualified`, `toolArtifactVerified` and `syntheticQualificationPassed` must be backed by the exact native run.
- `adapter` and `adapterArtifactSha256` must match the independently pinned Free Claude Code 6.19.56 wheel. Current SHA-256: `aa8f616be3fa899eb2bb3fb7413921194c07cdf0f5601145381b3b3afe3b791f`.
- `adapterQualified`, `adapterObservedIdentity`, `adapterRun` and `adapterReceiptSha256` must be backed by a separate actual FCC adapter tool-call run. A native provider smoke or a direct provider SDK/HTTP transport is not FCC adapter qualification.
- Route and provider receipts expire; refresh them before use.

## Credential secret

The optional Actions secret `AI_ORG_PROVIDER_CREDENTIALS` is a JSON object mapping provider IDs to API keys, for example:

```json
{
  "example-provider": "REDACTED_PROVIDER_KEY",
  "another-provider": "REDACTED_ANOTHER_KEY"
}
```

Do not use literal example keys. Kilo's anonymous free gateway can use `apiKeyRequired: false` and no credential entry. The controller writes the map to a mode-0600 temporary file, selects one route key into the private FCC config, then removes the map before FCC and agent execution. The agent process receives no provider credentials.

## Admission behavior

- The router ranks advisory preferences first, then considers every other route in the current receipt.
- A provider with a missing required credential is skipped.
- A route that fails pre-agent FCC tool-call preflight may be skipped in favor of another qualified route.
- If no route remains, the worker pauses.
- Once agent work begins, the worker never automatically replays the task on another model.
- Paid inference, paid fallback, automatic upgrades and credit purchases are prohibited.
