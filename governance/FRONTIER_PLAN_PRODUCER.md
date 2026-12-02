# Frontier frozen-plan producer

Status: implemented and deterministic test-covered; a new exact-main protocol-v2 run has not yet been dispatched or independently authenticated.

## Purpose

The first of four distinct owner-triggered producer workflow identities freezes the 33 practical role/variant inputs without calling a model or using provider credentials.

- Workflow: `.github/workflows/frontier-plan.yml`; name: Frontier frozen plan producer.
- Manual owner-only (`appsworld2027` actor and triggering actor), main-only.
- Checkout: exact dispatched `github.sha`, not the old mutable integration branch; the source SHA must equal the workflow SHA and the actual checkout.
- Read-only contents permissions; one UTF-8 `receipt.json` artifact named `frontier-frozen-plan-<attempt>-<run-id>`, retained 30 days.

The seed derives from the unique GitHub run ID and attempt. The receipt's canonical payload binds exact source commit, rubric, seed and every fixture/prompt digest. It also includes artifactProtocol:2. Prior plans remain historical and reproducible with the former source and protocol; they cannot be relabeled as new protocol-v2 evidence.

The new casebook freezes evaluator-facing **candidate interfaces** and supplemental fixture/hash for Maya, Arjun, Kiran and Leela. It supplies only task inputs and requirements, never locked test code, oracle results, independent verdicts or answer keys. Other roles receive their documented executable artifact contracts (browser service, database schema, integration interface, QA coverage, review/release shape). This removes the impossible requirement to produce an evaluator-specific hash and schema not supplied in the frozen task. Any protocol change changes the plan hash and requires a fresh plan.

## Receipt

The archive contains exactly `receipt.json`:
- schema:1
- kind:frozen-plan
- source:{repository,runId,attempt,workflowSha}
- subjectHash:canonicalHash(payload)
- payload:{schema,scope,rubricHash,sourceSha,seed,slots,artifactProtocol}

No prompt contents, model results, secrets or evaluator answer keys are uploaded in the receipt.

## Activation and limitations

1. Adopt exact reviewed main; manually dispatch the frozen-plan workflow.
2. Independently verify run, owner, triggering actor, main branch, path, numeric workflow ID, exact SHA, artifact metadata, canonical payload and immutable GitHub archive digest.
3. Configure owner-controlled trust pins only when live reviewed producers are actually present.
4. The staged follow-on workflows described in FRONTIER_PRODUCER_STAGING.md perform provenance/input preflight only. A green staging job is not a qualifying execution, independent quality or integrated evaluation receipt.

Do not count the earlier objective-only Q001 Kiran result as a practical frontier artifact or trusted admission.
