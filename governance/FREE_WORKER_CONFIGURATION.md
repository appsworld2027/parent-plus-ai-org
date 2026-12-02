# Free-model settings for the canonical AI Org worker

In the worker's GitHub repository, open **Settings → Secrets and variables → Actions → Variables**. Set the repository variable `AI_ORG_FREE_MODEL_ROUTING` to a JSON object. This variable contains preferences only. Keep eligibility evidence in `AI_ORG_PROVIDER_ELIGIBILITY`.

```json
{
  "enabled": true,
  "models": {
    "dev-coder": "groq/openai/gpt-oss-120b",
    "ai:fix": "groq/openai/gpt-oss-20b",
    "rex-reviewer": "groq/qwen/qwen3.8-27b"
  }
}
```

- **Automatic selection** is the default. Omit a stage or role to use the existing product preference or AI Org's ordered candidates for the task. A stage setting wins over a role setting. Test authoring and review use different seats, so set the stage when one role performs both.
- **Disable switching** with `"enabled": false`. The worker pauses if the preferred model is ineligible or fails preflight.
- **Enable switching** with `"enabled": true`. Before an agent starts, a 429 or provider 5xx can advance to the next distinct qualified model in the same seat. If the model has started work, the worker preserves the result or failure and does not replay the task automatically.
- The worker accepts the existing Groq two-route receipt or a validated multi-provider receipt. It uses only the exact Groq model IDs in the current receipt because this worker's runtime adapter is Groq-only. Every candidate must pass live identity and tool-call preflight. Admission failures and invalid tool or identity responses stop preflight.
- Configured builder candidates are GPT-OSS 120B and 20B. The current reviewer candidate is Qwen 3.8 27B. The 20B route requires its own evidence before it can be selected. A second independent reviewer requires its own runtime admission. Kilo, OpenRouter, NVIDIA and OpenCode catalog entries do not qualify as worker fallbacks by themselves.
- The held standard tool-enabled worker stays held. Exact model qualification runs keep their pinned settings. The Coach Plus synthetic pilot uses a separately scoped Kilo workflow and is outside this repository variable's execution path.
