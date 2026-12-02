# Frontier qualification: canonical verified admission composition
Status: deterministic candidate contract. Not live trusted admission, not
qualified runtime, no role register change and no production readiness.

## Preserve the existing trust architecture
Do not create a second signature/key system. Reuse the repository's
frontier-receipts.mjs authoritative GitHub Actions verifier, frontier-admission.mjs
weighted rubric, and existing 33-slot practical casebook and evaluators.
The decision-only role screens are diagnostic; leave ROLE_QUALIFICATION_ADMISSION
at 0/33, scoreFixture.trustedQualification=false. Existing objective-only
recovery validators remain unchanged until genuine qualifying evidence.

New assessVerifiedFrontierAdmission(input, trustedContext) takes the existing
frontier plan/runs/integrated bundle, plus controller-owned expectedSourceSha,
expectedPlanHash, policy (four distinct pinned producer workflows) and trusted
GitHub transport. Do not load the policy, pins, transport or adopted source/plan
digest from candidate data or unreviewed code. Use the actual canonical
GitHub metadata, immutable artifact digest and exact receipt.json payload
verification implemented in frontier-receipts.mjs; do not trust candidate flags.
Receipt format and bounded archive retrieval remain unchanged.

Before GitHub reads, bind the adopted plan/source, slot fixture and prompt
hash, exact run and attempt, and canonical execution and evaluator identities:
- actual execution runId = execution:<GitHub run id>:<attempt>; agentInstance =
  frontier:<role>:<GitHub run id>; payload includes exact independently observed
  provider/model/modelFamily and route/tool/artifact/attempt digests.
- independent evaluator uses its separately pinned workflow identity
  evaluatorId = workflow:<independent evaluator workflow id> and evaluatorRunId =
  evaluation:<GitHub run id>:<attempt>. Independent free-model evaluation binds
  reviewerRoute {provider, model, modelFamily, routeReceiptHash} to the same
  digest-authenticated payload, with different route digest, model and model
  family from the builder. The producer must independently verify actual
  eligibility and provider-observed identity; labels alone prove nothing.
  No human evaluator path is admitted until separate authenticated reviewer
  identity and evidence contract exists.
- integrated evaluator binds evaluationRunId = integration:<GitHub run id>:<attempt>
  and selectedEvidenceHash = canonicalHash of the exact selected role/variant,
  execution runId, execution/evaluation hashes and their respective receipt IDs,
  sorted by ASCII role/variant. A later authentic evaluation for the same
  execution requires a new integrated receipt; runIds alone are insufficient.
- no receipt, run or artifact can be reused across selected slots/receipt kinds;
  all exact-source receipts must be authenticated separately. Rejected evidence
  stays missing/unverified. No score averaging, threshold change or release.

Verified receipt metadata authenticates exact payload provenance; it is not
evidence that the producer was correct unless the actual producer is audited
and its isolation/independent evaluations proven. The existing rubric applies
90/100 per role+variant, all ten hard gates and all 15 integrated gates.
eligible-for-independent-review remains the maximum result, never productionReady.

## Bounded producer preflight
prepareIndependentFrontierEvaluation verifies exact adopted plan and execution
artifact receipt, separate pinned owner-only manual workflow context (source,
run, actor, triggering actor, workflow ID/path/SHA) and produces a reviewer
packet containing exact artifact and execution digests, role, fixture, prompt,
builder route, separate evaluator identity/attempt and required rubric checks.
It emits no receipt, verdict or inference authorization. Actual evaluator
must independently retrieve artifact bytes, regenerate the frozen fixture,
verify eligibility, perform locked deterministic evidence collection and
independent assessment before publishing. No direct general-worker writes.

prepareIntegratedFrontierEvaluation independently verifies all 67 selected
plan/execution/evaluation receipts and 33 individually eligible slots; it
rejects partial or failed slots, binds exact run/attempt and input digests and
lists all 15 required integrated gates. It emits selectedEvidenceHash alongside
the sorted selected manifest; the actual integrated receipt must bind the same
digest. It emits no verdict or receipt.

## Integration boundary and next actions
Only the frozen plan producer workflow exists on inspected main. Execution
preflight and observation contracts already exist; observed templates
explicitly set billing/isolation/installation unverified and cannot mint
trusted execution. Three live producers (execution, independent evaluation,
integrated evaluation) and their actual owner-approved workflow pins remain
absent. The existing frozen plan workflow is tied to the integration source;
its exact source adoption and current workflow pin must be independently
verified rather than assumed. Do not configure fake workflow IDs.

1. W1: current independently verified zero-charge eligible routes and exact
   model-family identities; preserve trial-only scope. The existing frontier
   observed execution still hardcodes Groq endpoint and route and needs actual
   provider-neutral safe runtime integration; do not simply relabel it.
2. W3: isolated controller/worker execution with actual observed adapter,
   egress and write separation; finalize true installation, provider route,
   artifact, usage and attempt evidence. Only then produce an authentic
   agent-execution artifact on its own reviewed owner-only workflow.
3. Build and independently review actual evaluation and fault/recovery
   integrated producer workflows, using existing casebook and evaluators.
   Execute the three variants per role, preserve all attempts and calibrate
   subjective criteria against independent expert references. Use this
   module's producer preflights; no synthetic test-double receipts are live.
4. Once independently verified real evidence exists, coordinate versioned
   migration of ROLE_QUALIFICATION_ADMISSION.json, recovery-validation.mjs's
   currentAdmissionState and merged-pointer validator (hardcoded 0/Q-001),
   fixture mapping, recovery tests, and current Issue #82 checkpoint.
   Count only current distinct case/model/fixture versions with authentic
   receipts and accepted independent quality; no historical or objective-only
   scores. Changed source/plan/model or revoked evidence invalidates affected
   prior qualification; preserve evidence and reason.
5. Perform integrated exact-head tests and separate launch go/no-go. No paid
   inference, data-boundary change, workflow activation, owner pin change or
   qualification promotion is authorized by this contract.

Deterministic test suite builds real bounded ZIP artifacts and SHA-256 digests
but uses synthetic GitHub transport metadata. It is not actual GitHub host
or model evidence. No new protected workflows or runtime permission changes.


## Protocol-v2 and canonical workflow staging (2 December 2026)

The frozen-plan workflow now binds both source and workflow to exact adopted main, and the versioned casebook includes the relevant candidate protocol and exact supplemental fixture, so locked evaluator interfaces are not hidden from the agent. The previous mutable integration source is retired for new plans. Prior receipts remain historical, not rewritten.

The three missing workflow identities have owner-only, main-only **staging preflights**, not live receipt producers. The controller retrieves authentic receipt payloads from authoritative GitHub metadata/digest-verified archives, verifies current run identity against controller-owned pins, regenerates the adopted versioned casebook, and for independent evaluation verifies the exact same-run companion evidence plus artifact manifest. Integrated staging binds all 33 selected authenticated execution/evaluation receipt pairs. See FRONTIER_PRODUCER_STAGING.md. No staging workflow uploads a receipt-named archive or invokes a model. Therefore all previous requirements for actual reviewed producer implementations, external billing/egress proof and integrated operational evidence still hold.
