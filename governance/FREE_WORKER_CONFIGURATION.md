# Free-model settings for the canonical AI Org worker

In the worker repository, open **Settings → Secrets and variables → Actions → Variables**.

- `AI_ORG_PROVIDER_ELIGIBILITY` contains the owner-attested, short-lived provider/model/adapter receipt. It must prove provider-enforced zero-charge billing, permitted data terms, exact upstream model identity, native tool calling and separate actual FCC adapter qualification.
- `AI_ORG_FREE_MODEL_ROUTING` contains preferences only. It is not a provider or model allowlist.
- `AI_ORG_PROVIDER_CREDENTIALS` is an optional Actions secret containing a JSON object that maps provider IDs to API credentials. Add only keys for routes that require them. No-auth free routes omit the key. Never place credentials in variables, issues, artifacts or agent prompts.
- The canonical worker has no provider-specific credential variable. All API credentials are supplied only through `AI_ORG_PROVIDER_CREDENTIALS`, keyed by provider ID.

Example preference variable:

```json
{
  "enabled": true,
  "models": {
    "dev-coder": ["provider-a/vendor/code-model", "provider-b/vendor/code-backup"],
    "ai:review": ["provider-c/vendor/reviewer-model"]
  },
  "taskClasses": {
    "product-reasoning": ["provider-d/vendor/reasoning-model"],
    "software-engineering": ["provider-a/vendor/code-model", "provider-b/vendor/code-backup"],
    "code-review": ["provider-c/vendor/reviewer-model"]
  },
  "builderModel": "provider-a/vendor/code-model"
}
```

These IDs are illustrative preferences, not approved or exclusive routes. A preference is selected only when its exact provider/model/adapter appears in the current receipt and its required credential is available. If a preference is unavailable, the router considers other qualified receipt routes in user preference order, task-class preference and the current receipt's preferenceRank. Newly discovered provider IDs and model IDs do not require source-code allowlist changes.

- **Automatic selection** is the default. Omit a stage or role to use the current eligibility receipt's ranked routes after task preferences. A stage preference wins over a role preference. Values may be one exact route or an ordered array. `taskClasses` supplies ordered preferences for the work type associated with each stage.
- **Disable switching** with `"enabled": false`. The worker uses only the preferred eligible model and pauses if it is unavailable or fails the adapter preflight.
- **Enable switching** with `"enabled": true`. Before an agent starts, a failed adapter readiness/tool-call preflight may advance to another qualified zero-charge route. The worker does not replay an agent task after work has started.
- Builder and independent reviewer should use different model families. Supply `builderModel` when the actual builder route is known; if the family cannot be established or no different-family reviewer is eligible, independent review pauses rather than claiming independence.
- The current worker adapter is Free Claude Code 6.19.56, pinned to SHA-256 `aa8f616be3fa899eb2bb3fb7413921194c07cdf0f5601145381b3b3afe3b791f`. The worker supports OpenAI Chat, OpenAI Responses and Anthropic Messages custom-provider formats over public HTTPS endpoints. A different client/adapter (for example, a CLI-only provider or local Ollama) needs its own pinned integration and qualification; this is not a provider/model allowlist.
- The provider credential map is written to a mode-0600 controller-only file, read only by the trusted adapter configurator, then removed. The full map is unset before FCC starts; FCC receives only the selected provider credential in its private configuration. The agent process receives no provider credentials.
- The actual worker path currently supports read-only synthetic execution. Standard tool-enabled execution remains held until controller and write-credential isolation is independently verified. A provider preflight is not proof of autonomous Parent Plus feature delivery.
- Paid API inference, paid subscriptions, paid credits, automatic upgrades and paid fallback are prohibited.

`builderModel` must be the exact builder route actually used for the current feature, not a general preference. Reviewers pause if that route is missing from the current eligibility receipt or its family cannot be verified. `preferenceRank` is an owner-supplied ordering, not an independently measured model-quality score. Automated task-specific quality scoring is not yet enabled; it requires trusted role-qualification evidence.

The variable also accepts the literal JSON values `false` (disable switching) and `true` (automatic switching with no explicit model preferences).

A configured `builderModel` is also an advisory builder preference after explicit stage, role, manifest, and task-class preferences. An observed builder route takes precedence for review. Stage and role preferences do not establish builder identity.
