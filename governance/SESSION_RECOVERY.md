# Interactive session recovery

Recover the actual project state before substantial execution. Authority comes from the adopted instructions and current founder/owner decisions; a progress checkpoint is evidence, never permission to change scope or merge.

## 1. Authoritative instructions and founder decisions

Retrieve `AGENTS.md`, `FOUNDER_OPERATING_CHARTER.md`, `governance/PERSONAL_OPERATING_STANDARD.md`, and `governance/decisions/LOG.md` from `appsworld2027/parent-plus-ai-org` at `main` for the currently adopted baseline. Then inspect the explicitly selected active candidate only for relevant branch-specific differences. Retrieve [the Founder Dashboard standard](FOUNDER_DASHBOARD.md) for substantial reporting. Until a draft is adopted through the applicable gates, treat its policy changes as proposals. Do not infer a change of execution mode or authority from an old branch name.

In Chat-only sessions, use connected GitHub reads and actions where available. Honor the founder's Chrome and Chat-only constraints; never switch to Work or Codex to recover context. A local checkout or CLI is not a prerequisite to recovering current programme state.

For Parent Plus, retrieve current `AGENTS.md` and `ai-workspace/development/SHARED_DEVELOPMENT_WORKFLOW.md` from `appsworld2027/Parent-plus-`, branch `MM/development`, if the work depends on that owner authority. The main-release approval, live database, production data, secrets, and paid-service boundaries remain controlling. Verify the live ref rather than relying on a historical SHA. Do not infer permission to modify Parent Plus from an AI Org checkpoint.

## 2. Latest active execution checkpoint and ledger

The current AI Org / Studio / Garage programme is [issue #82](https://github.com/appsworld2027/parent-plus-ai-org/issues/82). Retrieve the latest verified checkpoint comments (not the historical issue body alone), then the linked live PR, branch, evidence ledger and hosted run. A structured comment marker `ai-org:programme-recovery-v1` supplies the compact programme recovery pointer; it is not a new ledger. If newer comments describe changed facts, validate them and refresh the pointer rather than trusting stale status. PR #178 is closed as superseded source evidence. Its qualification-ledger snapshots are preserved byte-for-byte in `trial/branch-archive/programme-recovery/`, with exact source commits, Git blobs and historical case counts. The earlier v1 pointer is stale: main, the evidence-only PR and subsequent programme comments changed. Do not promote the historical 12/33 result to current qualification or re-open a dead source branch merely to satisfy the pointer. The strict smoke continues to return HOLD until a fresh, verified live checkpoint exists. The branch-specific M0 workflow is superseded by the optional `live_recovery` input of the existing Organization quality workflow (manual dispatch only; no model calls or writes). Never treat a synthetic case as product readiness.

The previous reporting branch `codex/phase3a-execution`, `governance/phase3a-execution.json`, `governance/PHASE_3A_CHECKPOINT.md`, PR #68, and batch commit `3a2d962cb3848fe6cb2fbdedda6a38cb812facae` are historical. The branch was unavailable during the 27 November audit; it is not an active recovery dependency. Historical pilot NO-GO/hold remains a boundary until superseded by verified explicit applicable authority. If that old ledger is ever needed, Check the reporting branch's current tip first; its current `continuation` pointer takes precedence within that historical ledger only. Owner branch tip `710082b2d8cf3c1007086df31f87b34ae8e02573` is historical evidence, not current permission.

## 3. Current PR and CI evidence

Always query GitHub for live state. Compare the checkpoint's current AI Org main SHA, active PR head/ref, exact evidence-run SHA and status, and qualification ledger count/next case. If any changed, inspect the current evidence and publish an updated programme checkpoint comment before resuming the affected work. Check current open integration candidates and their exact-head checks; do not merge a duplicate integration candidate. Distinguish synthetic tests, independent review, unattended runner evidence, founder-testable deployment and production readiness.

## 4. Historical context last

A newer durable execution checkpoint wins for next action; authoritative founder/owner decisions win for permission. Treat old roadmap and completed PRs as historical when their task state conflicts with the ledger or current PR/CI. If the ledger, Command Centre, PR, or CI evidence is missing or stale, record the limitation and stop dependent actions only. If current founder decisions or owner instructions conflict, preserve both records and pause only the affected action for resolution. Do not infer that an old roadmap item, pilot plan, merged PR, or passing check lifts a newer hold.

## 5. Source-loading record and read-only verification

In a handover, cite repository, exact ref/path, issue comment, PR head and run evidence for each important result; distinguish automatically loaded from explicitly retrieved sources. Save the smallest useful checkpoint in issue #82; do not create a replacement programme ledger. Qualify missing measurements as unavailable.

The read-only `npm run ai:recovery:smoke` validates the live programme pointer through GitHub HTTP reads without cloning old branches. In Chat without CLI, retrieve the same evidence through the GitHub connector: #82 issue and latest comments, current main SHA, active PR/head, exact workflow run, and linked qualification matrix at the PR head. Verify scope, total/accepted cases and next action; read authority documents before acting. Report success only when the evidence agrees. If access is unavailable or a marker is stale, stop the dependent resume and record the specific discrepancy, not a fabricated "PASS". The smoke performs no writes and makes no model calls.
