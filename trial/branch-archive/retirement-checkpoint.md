# Branch retirement checkpoint — 30 November 2026

Base integration: `37a32764a0ba3ea8b85b502ede328ba4fac67e12` (concurrent #200 merged, preserved). Main: `7f665fd0bdb3ccd77804aef75762697a1652b589`. No branch deletion, no main promotion, no provider inference or human review.

## Remaining drafts: source assessment

| PR | Changed paths | Exact | Evolved | Missing | Disposition |
|---|---:|---:|---:|---:|---|
| #187 | 4 | 1 | 3 | 0 | Closed; all 49 added nonblank lines in evolved files retained, acceptance-gate regression exact. |
| #130 | 27 | 21 | 6 | 0 | Closed as source incorporated; 14/14 isolated Course contract checks, live pilot remains HOLD. |
| #185 | 41 | 26 | 14 | 1 | Remaining M0 source branch workflow consolidated into existing quality; runtime additions retained/evolved. |
| #180 | 5 | 1 | 3 | 1 | Same missing obsolete branch-bound M0 workflow; opt-in read-only replacement, historical evidence archived. |

Actual historical snapshots (both 12/33 reported passes, not current qualification) in [programme-recovery](programme-recovery/manifest.json). The old pointer names a closed PR with a different head and stale main; newer comments exist. Strict proof still fails closed. Do not manufacture successful recovery or qualification. Historical branch heads are already reachable in integration. Do not promote all source to main until concurrently active frontier programme and checkpoints are reconciled.

## Deletion prefix

The six previously verified main-ancestor candidates remain the only deletion candidates pending source-retention and ref re-check. Use `Delete/<original-name>` as designation. First branch renamed and exact head verified: `Delete/ai/controller-atomic-routing-20261128` (922ffe461572ef1e8cb1db164235c0463581da21). All other names remain subject to live verification; do not duplicate refs or claim rename on a pending browser confirmation. No actual deletion. GitLab mirroring propagates names and deletes; reverify after rename and merge.

Prior [deletion-readiness report](deletion-readiness.md) and [machine ledger](deletion-readiness.json) remain dated snapshots, not live authorization. After integration checks and closure of #185/#180, 44 original branches still need main or separately protected durable retention before being marked. Keep current integration, work ref, and concurrent work. No source deletion of deliberately held failed experiments.
