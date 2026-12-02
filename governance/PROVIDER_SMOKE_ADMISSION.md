# Manual provider-smoke admission and evidence

The manual FCC smoke workflow is diagnostic, not a provider eligibility receipt or
an agent qualification. It never authorizes production, confidential source,
customer/child data, or unattended dispatch.

The `provider: "groq" or "nvidia"` schema below is a limitation of this legacy manual diagnostic workflow only. It is not a global provider allowlist and does not constrain the canonical worker, which now accepts any provider/model route with current evidence and a supported pinned adapter. A newly discovered provider may be qualified through its own native and actual-adapter evidence and then represented in the generic `AI_ORG_PROVIDER_ELIGIBILITY` receipt.

## Owner preflight (no inference until confirmed)

The repository owner must independently verify the provider account is
provider-enforced no-charge (no paid overage/upgrade or fallback), exact allowed
models, current provider terms permitting synthetic inputs, and the reviewed
workflow revision. Record the evidence privately where appropriate; only
sanitized references must enter the public repository. Do not put credentials or
account/customer data in a receipt, issue or Actions variable.

Set the owner-managed Actions variable AI_ORG_SMOKE_ADMISSION to a JSON object
with schema "ai-org-smoke-admission/v1". Required fields:

- provider: "groq" or "nvidia"
- sourceSha: exact reviewed main commit (not an arbitrary branch/tag)
- allowedModes: explicit modes for that provider
- models: exact model ID set for the chosen mode, defined by SMOKE_MODELS
- adapter: "free-claude-code@6.19.56"
- client: "claude-code@2.1.332"
- billingGuard: "provider-enforced-no-charge"; paidFallback: false
- dataClass: "synthetic-only"; privateOrCustomerData: false
- verifiedAt, expiresAt: UTC timestamps, maximum seven-day window
- billingEvidence, termsEvidence: sanitized owner evidence comment or matching
  official provider URL; a URL alone does not prove no-charge account status

Never create this claim from a successful API response, a model name, a free
label, a key's presence, or an assumption. Only the owner may manually dispatch
on main. Admission succeeds before a provider key is available to a probe;
unknown or expired evidence stops requests. The adapter smoke passes the fixed
synthetic CLI test as an unprivileged user without provider credentials in its
environment. Its report is diagnostic; upstream adapter identity is explicitly
unverified. Raw logs/transcripts and key files are not uploaded.

After admission, validate native exact response/tool arguments and independently
observe exact upstream adapter identity, actual model, cost/usage and tool
artifact. An actual adapter observation requires separate trusted evidence.
Only then may the owner supply AI_ORG_PROVIDER_ELIGIBILITY under its canonical
schema; the worker still independently validates the receipt's structure and
scope. This is not a substitute for independent checks of billing and evidence
provenance. A successful smoke is not one of the 33 scored role qualification
slots, independent review, Studio dispatch, or a complete synthetic product.

## Prior evidence retained (30 November 2026 UTC)

- Native smoke run 46496575023, exact source 4774346cceb11243328ced8784909876330115b8:
  both routes returned HTTP 200 with expected reported native model identities.
  That previous implementation accepted any tool call, not exact tool arguments.
- Adapter smoke run 46496582466 at the same source: both diagnostic jobs passed
  through FCC 6.19.56 and Claude Code 2.1.332, exit 0. The previous check accepted
  a substring in a file; it did not prove exact tool response or upstream
  identity. Preserve as historical smoke evidence, not trusted eligibility.
- No independent provider zero-charge billing/terms evidence observed; trusted
  role qualification remains 0/33 unless updated by the authoritative ledger.
