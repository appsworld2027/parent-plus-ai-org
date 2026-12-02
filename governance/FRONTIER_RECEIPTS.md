# Trusted frontier evaluation receipts
Status: deterministic verifier and test fixtures only; **not live trusted admission**.

The frontier admission gate accepts a synchronous verifier, not candidate assertions. A trusted controller first builds an index of exact receipts from GitHub Actions, then passes its verifyReceipt callback to assessFrontierAdmission. Candidate input must never select the repository, owner, workflow identity, workflow SHA or transport.

## Receipt contract
An ID is gh:<run-id>:<run-attempt>:<artifact-id>. The trusted artifact must be named frontier-<kind>-<attempt>-<unique-tag> and contain exactly receipt.json, encoded UTF-8.
The JSON contains schema:1, kind, source:{repository,runId,attempt,workflowSha}, subjectHash and payload. The hash is the admission gate's canonicalHash(payload). Kinds: frozen-plan, agent-execution, independent-evaluation, integrated-evaluation.

The verifier checks the repository, trusted actor and triggering actor, completed successful manual dispatch, four distinct pinned workflow IDs and paths, exact producer head SHA, run attempt, artifact run/repository metadata, unexpired archive, authoritative GitHub archive digest and size, bounded extraction, and exact source and payload bindings. Wrong or missing evidence is rejected. An identical receipt ID may not be trusted twice. Maximum 68 receipts. The controller must retain all failed attempts separately; this module does not declare any model output correct.

## Runtime
Node 22, GitHub CLI authenticated with read-only Actions/repository access, unzip. No model keys or inference are used by the verifier. Only GitHub's fixed repository API metadata and ZIP endpoint are allowed. The tests generate synthetic ZIP receipts with zip; they never contact GitHub or model providers.

Use buildVerifiedReceiptIndex(requests, {policy, transport:createGitHubReceiptTransport()}) in a trusted context. Then pass the result's verifyReceipt function to assessFrontierAdmission. A rejected receipt must be treated as missing/unverified. No policy is shipped: production cannot be enabled until four actual, separate producers are independently audited, pinned and tested against real Actions artifacts. Pin the exact workflow dispatch commit and owner/user numeric identities in controller-owned configuration. Never take this policy from an agent-produced file.

## Historical model-artifact screens — not qualification

Two limited native model-artifact attempts were executed on temporary pull-request workflows before the current assessment:

- **Dev / normal:** Actions run [46044565022](https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46044565022), workflow `.github/workflows/model-trial.yml`, event `pull_request`, run head `b2f78aeaf3306c7a24528f843e73cf65a69bf9a9`, artifact source SHA `2d1a0248cd3f5c4f6491f7868c662ce37f1c4c70`. Attempt metadata reported Groq / `qwen/qwen3.8-27b`, 2,920 tokens, no tool execution. Independent locked board behavior passed **12/12**.
- **Quinn / normal:** Actions run [46045161125](https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46045161125), same temporary workflow and `pull_request` event, run head `43a13aa984cbaaaa1463d306da52521e80f7492a`, artifact source SHA `1c10b67ef1eeecfc3a05263cef197fa84ba76697`. Attempt metadata reported Groq / `qwen/qwen3.8-27b`, 3,441 tokens, no tool execution. The clean reference failed **1/10** tests because one assertion required an exception message not specified by the contract. Its coverage manifest also reused `c1` for every test ID, omitted rubric criteria `c2`, `c6` and `c8`, and used coverage names that did not exactly match the executed test titles. The mutant runs did not execute.
- Both runs were PR-triggered through one temporary workflow, not four distinct pinned `workflow_dispatch` receipt producers. The run-head/source-SHA mismatch also prevents admission under the current verifier. Zero-charge billing eligibility was not independently verified. These are retained historical attempts, not qualifying receipts or evidence of zero cost.

## Quinn QA artifact screen

`evaluateQuinnTests(fixture, candidate, controls)` now validates the exact two-file manifest, unique `Qnn` IDs, exact TAP test-name mapping, criterion coverage, and pending independent-evidence fields before reporting a mutation screen. It executes the candidate suite against a clean reference and two controller-owned seeded defects. The result always remains `qualified:false`; it is a deterministic pre-screen, not a full 100-point role score or independent admission.

## Remaining milestones
1. PRs #131 and #132 are merged into `main`; #132 merged at `c89cffc995a5c0d3b3c7ab42ed298a9d4c7682cf`. Their scope is deterministic admission, casebook, artifact intake, provenance-verifier logic and isolated evaluators—not the live 33-run qualification.
2. Build the separate frozen-plan, agent-execution, independent-evaluation and integrated-evaluation artifact producers with distinct workflow identities and trusted controller-owned pins.
3. Verify live GitHub API metadata and downloaded archives at pinned SHAs; if API fields differ, update the verifier with a real recorded fixture rather than relax provenance.
4. Execute the actual 33 role-variant tasks within independently verified zero-charge quota; assess artifacts and full workflow, retain all attempts and do not count synthetic fixtures as qualification.

## Frozen casebook / artifact intake
prepareFrontierCasebook({sourceSha,seed}) creates the exact 33 distinct role/variant tasks, stable synthetic data, role-specific file deliverables, scoped prompts, fixture and prompt hashes, and frozen plan payload. The same seed/SHA reproduces the plan. The controller selects seed/source, never the candidate. The casebook intentionally does not provide evaluator answer keys; the review slots contain a functional control or a seeded candidate defect and tests verify these executable differences. Artifact intake checks bounded exact file names and content, computes a deterministic artifact hash, and never executes, scores or qualifies candidate output. It is an intake surface, not a sandbox: code/SQL/HTML must subsequently be validated and executed in independent isolated evaluators. A model producing an artifact is not proof it is correct.

The live pilot must supply all eleven canonical org/agents/<role>.md definitions from the exact checked-out source commit; the casebook binds each role's raw text and SHA256 into its frozen fixture and prompt. Omission is permitted only for structural test fixtures, not agent execution.

## Independent board behavioral runner
evaluateBoardCode accepts only bounded board module text and a controller-selected locally available digest-pinned Node image. It creates an isolated temporary directory with the candidate and twelve locked assertions, mounts it read-only, disables networking, drops privileges, limits memory/processes/CPU/time/output, and cleans up the container and directory even on failure. It requires a complete TAP summary (all 12, no skipped or todo) and exit status. It returns the exact candidate, test and output hashes and behavioral status, never qualified=true. CI proves the locked suite against a clean control, replay and tenant-leak mutants and incomplete-process exit. This is not a substitute for independent code review or full role/organization qualification. Other role evaluators and authenticated receipt producers remain to build. 


## Authoritative receipt loading for producer preflights

In addition to verification against a known expected payload, loadVerifiedFrontierReceipt reconstructs a producer's input from the exact verified canonical archive, rather than accepting candidate dispatch JSON. Both run and artifact metadata must name main. The expected plan/source is adopted separately by the controller. loadVerifiedFrontierExecutionEvidence additionally reads the separately named same-run companion evidence archive, verifies immutable archive digest and exact canonical hashes of files, route, tool and attempt evidence, and rejects unknown billing, unverified installation/isolation, duplicate requests and mismatched attempt identity. Authentic transport metadata cannot certify the truth of a producer's measurement; independently review and pin the actual producer before relying on its claims.
