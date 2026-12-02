# W1 → W2: free-model candidate and screening workplan

**Status at main `297880fe2be349a796c1a1fa76f89e58fda77e75`, 2 December 2026:** 1/33 objective screens passed in the current sequence; 0/33 trusted role admissions. No standard worker, scheduled recovery, production or private-data activation. The matrix is advisory; it does not issue or renew an eligibility receipt.

## Candidate evidence

| Candidate | Native + exact FCC adapter evidence | Current candidate use | Known limitation |
|---|---|---|---|
| Groq `openai/gpt-oss-120b` | Runs 46578583639 / 46578587451, owner-attested receipt | Existing baseline only | Prior Q-001 objective failure 3/5 (run 46862191266); don't preferentially rerun merely to obtain a pass |
| Groq `qwen/qwen3.8-27b` | Same baseline receipt/run pair; distinct model family Qwen | Alternate independent review candidate only when actual author evidence proves distinct family | Rate/TPM limits; no trusted review yet |
| Kilo `nvidia/nemotron-3.5-super-vl:free` | Native 46862986680, FCC 46862715801 | Current candidate for synthetic builder/author role screens, exact selected route | Trial data terms; anonymous exact `:free`; current catalogue recheck required; Q-001 passed 5/5 but no trusted admission |
| Kilo `baidu/ernie-5.5-flash-preview:free` | Native 46862986680, FCC 46788159065 | Candidate for independent synthetic reviewer when provenance proves distinct family from actual author | Prior HTTP 429; no blind repeat or substituted paid route; current catalogue check |
| OpenRouter `google/gemma-4-31b-it:free` and `baidu/ernie-5.5-flash-preview:free` | Native probes historically HTTP 429; FCC evidence absent | Discovery only; no role dispatch | Verify current catalogue/entitlement, native and exact FCC evidence before receipt |
| NVIDIA direct `nvidia/nemotron-3.5-lightning-30b-a3b` | Historical native exact tool call; account entitlement and FCC evidence incomplete | Discovery only; no role dispatch | Trial restrictions and account zero-charge guarantee not independently established |
| Kilo `nvidia/nemotron-3-ultra-550b-a55b:free` and `nvidia/nemotron-3.5-lightning:free` | Current public catalogue rows advertise zero prompt/completion and tools/tool_choice; separate Kilo exact-route receipts absent | Discovery only; candidate for future native/FCC qualification | Same NVIDIA family as Super, not independent reviewer of Super; trial-only and `mayTrainOnYourPrompts=true` |
| Other exact models/providers | Read-only catalogue discovery for Kilo/OpenRouter; generic owner receipt accepts other qualified providers | Discovery only until evidence | Fixed safe endpoint/adapter or implement separately qualified transport |

Current provider sources rechecked 2 December 2026: [Kilo catalogue](https://ai-gateway.kilo.ai/api/v1/models), [Kilo model/data terms](https://kilo.ai/docs/gateway/models-and-providers), [anonymous access](https://kilo.ai/docs/gateway/authentication), [billing](https://kilo.ai/docs/gateway/usage-and-billing), [OpenRouter free-model terms and limits](https://openrouter.ai/collections/free-models). The Kilo exact catalog rows for Nemotron Super VL, ERNIE Flash Preview, and the additional Ultra and Lightning candidates advertise zero prompt and completion prices and tool support; all four flag prompt-training permission, so no sensitive or confidential payload. The catalogue advertises Super VL context 1M/max completion 131,072, ERNIE ~1.024M/921,600, Ultra and Lightning 1M/65,536. These published limits are capability hints, not measured safe response budgets or guarantees. Kilo currently states 200 free requests/hour/IP regardless of authentication; OpenRouter free variants are restricted to 20 requests/minute and 50/day without credit purchase, and failed requests count. Do not buy quota or switch to dynamic aliases to evade limits. A live model call remains a separate independently verified check.

The 2 December scoped Kilo receipt was installed and read back (Issue #82 checkpoint #7344037676); receipt scope is synthetic role qualification only. The receipt expires 9 December at 11:11:16.182 UTC, subject to current provider catalog and evidence. General routing intentionally remains disabled. Candidate rows never extend authorization.

## Qualification order

| Cases | Agent | Synthetic role candidate | Current outcome |
|---|---|---|---|
| Q-001–003 | Kiran | Nemotron via Kilo | Q-001 5/5 objective passed; Q-002–003 pending |
| Q-004–006 | Leela | Nemotron via Kilo | Pending |
| Q-007–009 | Maya | Nemotron via Kilo | Pending |
| Q-010–012 | Arjun | Nemotron via Kilo | Pending |
| Q-013–015 | Iris | Nemotron via Kilo | Pending |
| Q-016–018 | Dev | Nemotron via Kilo | Pending |
| Q-019–021 | Tara | Nemotron via Kilo | Pending |
| Q-022–024 | Ravi | Nemotron via Kilo | Pending |
| Q-025–027 | Quinn | Distinct-family ERNIE/Qwen candidate only where actual author provenance is present for verdict seat; author seat may use builder | Pending; do not infer author identity |
| Q-028–030 | Rex | Distinct-family ERNIE/Qwen candidate only where actual author provenance is present | Pending; do not infer author identity |
| Q-031–033 | Sam | Nemotron via Kilo | Pending |

These are hypotheses for objective screens, not evidence of the best model for every role. Do not run all 33 blindly after repeated model failure: evaluate first distinct objective outcome, preserve attempt evidence, stop on provider 429 with documented Retry-After/capacity signal, or choose an independently eligible exact candidate for a new authorized read-only synthetic attempt. Do not retry an already passed screen just to reproduce green CI. A reviewer must never be selected as independent based on a guessed builder preference or eligible route order. The worker currently fails closed when reviewer builder provenance is absent; implement authentic source-bound evidence before enabling that seat.

## Verified Q-001 artifact

- Run [46871608690](https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46871608690), exact main SHA, attempt 1, route `kilo/nvidia/nemotron-3.5-super-vl:free`.
- Artifact 15599270537 independently downloaded; SHA-256 `65fa8b9becbd4f3d2455847ca41e221387870d7b75129ee0bc48d255cf8e487f`.
- Objective 5/5, exact shape/route, trustedQualification=false, independentQualityAssessment=not-assessed, billingStatus=provider-billing-unverified.
- Usage artifact 15598883453 SHA-256 `af1a6b5103572e34c885f97c67e624c1e3d18eb30ec7f97928f94eee7ca3f2ac`: 679 input, 1,460 output client-reported tokens, cost null, provider usage unconfirmed.
- No paid fallback authorized. Actual zero-billing is not independently attested, so don't report a monetary zero.
- Independent evaluation and integrated receipts must bind exact run, attempt, fixture/prompt, output, role, model, actual independent reviewer, and authoritative artifact digest. Evaluation must not disclose hidden answers to candidate. Objective screening is never trusted promotion.

## Operational handover

1. Re-read exact main and owner eligibility scope. Before each explicit route, validate receipt and current catalogue via canonical preflight. Never send non-synthetic, customer/private data, or credentials to an anonymous Kilo route.
2. W2 owns trusted admission; W1 discovery/route selection does not alter the ledger. Confirm exact fixture/run outcome, archive checked evidence and preserve failures.
3. W3 owns runtime security and actual authorized writes; W4 orchestrates; no general activation before their release gates and independent qualification.
4. Keep full external provider terms and physical request ceilings; implement progressive deliverable checkpoints for larger work elsewhere, not increased or repeated blind requests.

## Restriction disposition

| ID | Previous effective behavior | Replacement | Classification / verification |
|---|---|---|---|
| W1-R1 | Native smoke uses first duplicate row and general numeric coercion (e.g. blank/false as zero) | Strict decimal zero, unique exact ID, ancillary advertised text/request/reasoning/cache price check | Unsafe false confidence removed; positive and negative offline tests |
| W1-R2 | Catalogue-based discovery tied to exact static smoke default models | Read-only Kilo/OpenRouter catalogue discovery returns new candidates without dispatch/authorization; prior owner-approved smoke still bounded | Unnecessary discovery restriction replaced; static inference scope safeguard retained |
| W1-R3 | Kilo current exact recheck validates prompt/completion only; OpenRouter explicit route accepts receipt alone | Shared strict price and tool gate, fixed OpenRouter endpoint and anonymous catalogue recheck before exact synthetic inference | Safety strengthening; no scope promotion |
| W1-R4 | FCC pinned adapter, one provider attempt, HTTP read timeout 600s; native smoke response 256 KiB, output 128/512 tokens for fixed synthetic tool probe | Retained for isolated diagnostics/transport; not general substantive quality cap | Genuine adapter/fixture boundaries; progress-based work continuation and substantive limits owned by other workstreams |
| W1-R5 | Canonical review requires actual builder family; provider limits/rate limits external | Retain fail-closed unknown provenance, exact family exclusion, checkpoint and no automatic replay after work starts | Essential quality/security control; external availability still unresolved |
| W1-R6 | Client alias usage may differ from actual route; billing details not exposed by adapter | Current usage export keeps requested route and client alias distinct, providerUsageConfirmed=false and cost=null; no evidence fabricated | Retained truthful reporting; independent billing proof remains blocked |

This workplan is a dated candidate matrix; no model is generally approved by its presence here, and no external limit has been lifted.
