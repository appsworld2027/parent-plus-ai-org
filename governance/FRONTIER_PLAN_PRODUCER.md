# Frontier frozen-plan producer

Status: **implemented and CI-tested; not yet dispatched and not a trusted receipt**.

## Purpose

The first of four separate receipt producers is a deterministic, owner-triggered workflow. It freezes the exact 33 role/variant inputs without calling a model, using provider credentials, or performing external writes.

## Workflow

- Workflow: `.github/workflows/frontier-plan.yml`
- Workflow name: `Frontier frozen plan producer`
- Trigger: manual `workflow_dispatch` only.
- Authorized actor: `appsworld2027`.
- Workflow branch: `main`.
- Source checkout: exact current head of `integration/all-branches-20261130`.
- Timeout: five minutes.
- Permissions: repository contents read only.
- Artifact: one UTF-8 `receipt.json`, named `frontier-frozen-plan-<attempt>-<run-id>`, retained for 30 days.

The workflow commit and source commit are deliberately separate:
- `receipt.source.workflowSha` binds the manual workflow run's `GITHUB_SHA`, which is what the trusted receipt verifier pins against the GitHub run head.
- `receipt.payload.sourceSha` binds the exact integration source revision from which the casebook, rubric and all eleven canonical role definitions are loaded.

The source checkout records its exact HEAD and verifies that it matches the remote integration branch head at checkout time. The seed is derived from the unique GitHub run ID and attempt. The seed is part of the frozen plan payload and therefore part of its canonical subject hash; a later worker can regenerate the exact 33 prompts and fixtures from the same source SHA and seed.

## Receipt contract

The uploaded archive contains exactly `receipt.json`:
- `schema: 1`
- `kind: frozen-plan`
- `source: { repository, runId, attempt, workflowSha }`
- `subjectHash: canonicalHash(payload)`
- `payload: { schema, scope, rubricHash, sourceSha, seed, slots }`

No prompt contents or evaluator answer keys are uploaded in the receipt. Each of the 33 slots binds one role, one variant, one fixture hash and one prompt hash.

## Safety and limitations

- No model provider, model API, API key, secret or paid fallback is used.
- No Codex, Claude Code, ChatGPT Work or browser automation is used.
- The workflow is manual, owner-only, main-only, bounded and read-only apart from the Actions artifact.
- The producer does not execute agent tasks, score role quality or authorize release.
- A successful upload is not yet a verified receipt. The controller must independently verify the actual GitHub run, workflow ID/path, actor and triggering actor IDs, run head SHA, artifact metadata, archive digest, exact ZIP contents and canonical payload binding.
- The trusted receipt policy remains controller-owned and unconfigured. The other three distinct producers—agent execution, independent evaluation and integrated evaluation—remain to be built and pinned.

## Activation sequence

1. Merge the producer implementation and tests into `main`.
2. Merge `main` back into `integration/all-branches-20261130` so the exact source checkout contains the producer script and updated seed-bound casebook.
3. Manually dispatch `Frontier frozen plan producer` from `main`.
4. Inspect the completed run and download its artifact; verify the one-file archive and all source/hash bindings.
5. Do not pass the receipt to production admission until the four-workflow controller policy has been configured and independently tested.
