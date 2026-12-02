# Free-model settings for the canonical AI Org worker

In the worker repository, open **Settings → Secrets and variables → Actions → Variables**.

- `AI_ORG_PROVIDER_ELIGIBILITY` contains the owner-attested, short-lived provider/model/adapter receipt. It must prove provider-enforced zero-charge billing, permitted data terms, exact upstream model identity, native tool calling and separate actual FCC adapter qualification.
- `AI_ORG_FREE_MODEL_ROUTING` contains preferences only. It is not a provider or model allowlist.
- `AI_ORG_PROVIDER_CREDENTIALS` is an optional Actions secret containing a JSON object that maps provider IDs to API credentials. Add only keys for routes that require them. No-auth free routes omit the key. Never place credentials in variables, issues, artifacts or agent prompts.
- Legacy `GROQ_API_KEY` is supported only as a compatibility input. New provider integrations should use the generic credential map.

Example preference variable:

```json
{
  "enabled": true,
  "models": {
    "dev-coder": "groq/openai/gpt-oss-120b",
    "ai:fix": "kilo/baidu/ernie-5.5-flash-preview:free",
    "rex-reviewer": "openrouter/google/gemma-4-31b-it:free"
  },
  "builderModel": "groq/openai/gpt-oss-120b"
}
```

These IDs are illustrative preferences, not approved or exclusive routes. A preference is selected only when its exact provider/model/adapter appears in the current receipt and its required credential is available. If a preference is unavailable, the router considers other qualified receipt routes in preference/quality order. Newly discovered provider IDs and model IDs do not require source-code allowlist changes.

- **Automatic selection** is the default. Omit a stage or role to use the existing advisory preference order and then all other qualified routes. A stage preference wins over a role preference.
- **Founder model options:** set `models` by stage (for example `ai:discovery`, `ai:build`, `ai:review`) or role (for example `maya-ai-pm`, `dev-coder`, `rex-reviewer`). A stage preference takes precedence over a role preference. Set `builderModel` as the default builder preference and as the model-family anchor for independent review when the controller has not supplied the observed builder route. Add an optional reasoning suffix such as `@high` or `@medium` to a preference. These remain preferences only: the exact route must still be present in the current eligibility receipt, have its required credential, and pass adapter preflight.
- The controller-observed builder route takes precedence over the configured `builderModel` anchor. If neither is known, an independent reviewer must pause; the router must never guess that reviewer independence has been achieved.
- **Disable switching** with `"enabled": false`. The worker uses only the preferred eligible model and pauses if it is unavailable or fails the adapter preflight.
- **Enable switching** with `"enabled": true`. Before an agent starts, a failed adapter readiness/tool-call preflight may advance to another qualified zero-charge route. The worker does not replay an agent task after work has started.
- Builder and independent reviewer should use different model families. Supply `builderModel` when the actual builder route is known; if the family cannot be established or no different-family reviewer is eligible, independent review pauses rather than claiming independence.
- The current worker adapter is Free Claude Code 6.19.56, pinned to SHA-256 `aa8f616be3fa899eb2bb3fb7413921194c07cdf0f5601145381b3b3afe3b791f`. The worker supports OpenAI Chat, OpenAI Responses and Anthropic Messages custom-provider formats over public HTTPS endpoints. A different client/adapter (for example, a CLI-only provider or local Ollama) needs its own pinned integration and qualification; this is not a provider/model allowlist.
- The provider credential map is written to a mode-0600 controller-only file, read only by the trusted adapter configurator, then removed. The full map is unset before FCC starts; FCC receives only the selected provider credential in its private configuration. The agent process receives no provider credentials.
- The actual worker path currently supports read-only synthetic execution. Standard tool-enabled execution remains held until controller and write-credential isolation is independently verified. A provider preflight is not proof of autonomous Parent Plus feature delivery.
- Paid API inference, paid subscriptions, paid credits, automatic upgrades and paid fallback are prohibited.

The variable also accepts the literal JSON values `false` (disable switching) and `true` (automatic switching with no explicit model preferences).
