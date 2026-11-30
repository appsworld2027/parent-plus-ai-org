## Demo Pack
<!-- Required by AGENTS.md §7A. The founder reads ONLY the first section. Infra PRs with no feature contract: write "n/a" in the AC table. -->

### For the founder (2-minute read)
**What you can do now:** <one or two plain-language sentences>
**Preview link:** <Vercel preview URL — opened successfully: yes/no>
**Try it in 3 steps:**
1.
2.
3.
**Needs your decision:** none | <link to ai:founder-decision>

### Acceptance criteria
Contract: `docs/product/<feature-slug>/ACCEPTANCE.md` (approved: <founder decision link>)

| AC | Result | Evidence (screenshot or test run link) |
|---|---|---|
| AC-01 | pass / fail | |

### Decisions I made on my own
-

### Known gaps and risks
-

### Engineering evidence
- PR type: contract (`ai:contract`) | build | fix | infra
- CI run (unit tests, typecheck, lint, acceptance tests):
- `contract-lock` check:
- Independent review (Rex — model used — verdict):
- Fix rounds used: <n>/5
- Candidate commit:

## Mandatory branch integration register — Zero Unmerged Branch Policy

Read [BRANCH_MANAGEMENT.md](../BRANCH_MANAGEMENT.md). Fill before merge; record actual merge and parent verification in the durable task checkpoint after merge.

- Immediate parent/base and its starting SHA:
- Purpose/scope and ultimate authorized integration destination:
- Exact reviewed head SHA, full diff reviewed (including others' commits), latest parent synchronized:
- Conflicts and resolutions (or none):
- Pre-merge checks and evidence links (explain unrun/not-applicable):
- Required checks/reviews and protection satisfied:
- Task register (include every created/used branch):

| Branch | Parent | PR | Code reviewed | Tests before/after | Integration state / merge SHA |
| --- | --- | --- | --- | --- | --- |
| | | | | | IN PROGRESS |

Post-merge: verify actual merged PR, remote parent contents, merge SHA and parent checks; record results and reconcile all task branches. No COMPLETED report while outstanding changes or verification remain. Do not delete a branch without explicit founder authorization.
