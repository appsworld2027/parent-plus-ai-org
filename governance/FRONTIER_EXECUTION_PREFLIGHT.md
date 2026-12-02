# Frontier agent execution — deterministic preflight

**Status: implementation of the preflight only.** No adapter invocation, execution receipt, live provider eligibility, scoring, or release authorization. Parent branch: `integration/all-branches-20261130`. The integration draft #188 remains HOLD.

## Decisions

- 2026-11-30: choose a new methodology-bound frozen plan rather than append stage instructions after freezing an existing prompt. The earlier verified run 46364665139 remains historical evidence, not an executable plan.
- Choose a single-slot, no-tools, one-attempt artifact packet rather than the broad issue worker, unverified native route or automatic fallback. Quinn's fixture is test authoring, so uses the builder family; Rex receives the canonical reviewer route. No model is considered qualified by a preflight.
- Keep actual provider/adapter activation blocked until independent zero-charge evidence and the four distinct owner-pinned workflow identities exist. Never add fake pins or use a candidate-supplied policy.

## Flow

1. An owner-only main manual execution workflow (future) must select an exact frozen source commit, trusted controller configuration and actual receipt ID. Code must be reviewed at that source; no arbitrary branch execution.
2. `frontier-stage-inputs.mjs` loads all eleven canonical role definitions and verifies pinned Superpowers skill blobs with `stage-method.mjs`. Freeze the methodology packet into the fixture AND prompt digest. The plan CLI now does this. Pure legacy fixture generation remains reproducible; a legacy plan is rejected at execution preflight.
3. `prepareFrontierExecution` requires a clean source checkout with exact HEAD, exact owner manual dispatch context, a selected role/variant, and current canonical `AI_ORG_PROVIDER_ELIGIBILITY` value. It uses the provider-neutral eligibility validator for any provider/model route supported by the pinned FCC custom-provider adapter; the receipt must bind exact upstream identity, native tool-call evidence and a separate actual adapter run. A structurally valid owner receipt is not itself independent proof of billing.
4. Regenerate the complete 33-slot casebook and compare the exact canonical hash. Verify the frozen-plan artifact using the existing GitHub receipt verifier, controller-held four-workflow pins, metadata and ZIP bytes.
5. Return only a preflight packet containing exact fixture/prompt hashes and text, approved route and eligibility hash, and a bounded no-tools/no-write one-attempt policy. The packet is not an agent-execution receipt. The controller must recheck eligibility immediately before the future provider call and retain actual adapter-observed model identity, route/tool/attempt and artifact bytes. Provider response errors, quota exhaustion or missing telemetry must pause, not create a qualified receipt or retry blindly.

Next: implement and independently review a no-tools FCC execution boundary and actual observed receipt/artifact finalization, then build the independent evaluator and integrated producer; configure owner policy only after all four workflows are reviewed and registered. Refreeze on the adopted source and run only after provider-enforced zero-charge eligibility is verified. The initial plan receipt does not satisfy the newly required method binding.

No credentials are needed by CI. Tests use synthetic eligibility and archive metadata only, and reject stale/missing eligibility, wrong actor/source/slot/hash, legacy plan, missing controller pins, and untrusted receipt.
