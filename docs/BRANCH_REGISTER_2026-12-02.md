# Cross-Repository Branch Integration Register — 2026-12-02

Addresses `#272` (`P0: Complete cross-repository Zero Unmerged Branch Policy reconciliation`) under [BRANCH_MANAGEMENT.md](../BRANCH_MANAGEMENT.md).

## Shared Reusable Workflow

Canonical reusable workflow in AI Org: [reusable-branch-policy.yml](../.github/workflows/reusable-branch-policy.yml) (with local caller [branch-policy.yml](../.github/workflows/branch-policy.yml) and policy engine [branch-policy.mjs](../scripts/branch-policy.mjs)).

Caller template for `appsworld2027/ai-org-studio`, `appsworld2027/Parent-plus-`, and `appsworld2027/studio-garage`:

```yaml
name: Branch policy
on:
  pull_request:
  create:
  delete:
  push:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
jobs:
  branch-policy:
    uses: appsworld2027/parent-plus-ai-org/.github/workflows/reusable-branch-policy.yml@main
    with:
      max_branches_per_tool: 3
```

---

## Live 4-Repository Snapshot (`2026-12-02T18:02Z`)

### 1. `appsworld2027/parent-plus-ai-org`
- Tool counts (cap `3`): `chatgpt`=2/3, `Gemini`=2/3 (with `Gemini-cross-repo-branch-policy`), `Claude`=0/3 | Naming violations: none

| Branch | Tool | Parent | Head SHA | Open PR | Ahead / Behind | Files | Naming | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `main` | - | `main` | `ef72091` | none | base | - | non-tool | `DEFAULT_OR_PROTECTED` |
| `Gemini-w1-qualification-routing-matrix` | Gemini | `main` | `c09f526` | #297 | 5 / 0 | 65 | valid | `BLOCKED_OPEN_PR` |
| `chatgpt-durable-recovery` | chatgpt | `main` | `64d95fd` | #296 | 18 / 0 | 5 | valid | `BLOCKED_OPEN_PR` |
| `chatgpt-model-routing-audit` | chatgpt | `main` | `a15a709` | #294 | 46 / 0 | 20 | valid | `BLOCKED_OPEN_PR` |
| `fix/model-routing-preferences-and-groq-compat` | - | `main` | `cdea8e9` | #295 | 5 / 0 | 3 | non-tool | `BLOCKED_OPEN_PR` |

### 2. `appsworld2027/ai-org-studio`
- Tool counts (cap `3`): `chatgpt`=3/3, `Gemini`=1/3, `Claude`=0/3 | Naming violations: none

| Branch | Tool | Parent | Head SHA | Open PR | Ahead / Behind | Files | Naming | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `main` | - | `main` | `e251d7d` | none | base | - | non-tool | `DEFAULT_OR_PROTECTED` |
| `Gemini-studio-p0-execution` | Gemini | `main` | `6cf531c` | none (#65 merged) | 0 / 1 | 0 | valid | `MERGED_RETIREMENT_CANDIDATE` (requires founder authorization) |
| `chatgpt-full-studio-render` | chatgpt | `main` | `dc32255` | #67 | 7 / 8 | 5 | valid | `BLOCKED_OPEN_PR` |
| `chatgpt-provider-neutral-status` | chatgpt | `main` | `ca40937` | #64 | 14 / 9 | 7 | valid | `BLOCKED_OPEN_PR` |
| `chatgpt-studio-audit-fixes` | chatgpt | `main` | `a157be3` | #56 | 16 / 15 | 20 | valid | `BLOCKED_OPEN_PR` |

### 3. `appsworld2027/Parent-plus-`
- Tool counts (cap `3`): `chatgpt`=2/3, `Gemini`=0/3, `Claude`=0/3
- Naming violations: `ChatGPT/Coach-Plus-Product-QA-20261202`, `ChatGPT/coach-plus-comprehensive-qa` (expected lowercase `chatgpt-<purpose>`)

| Branch | Tool | Parent | Head SHA | Open PR | Ahead / Behind | Files | Naming | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `main` | - | `main` | `301c398` | none | base | - | non-tool | `DEFAULT_OR_PROTECTED` |
| `MM/development` | - | `main` | `af3c225` | none | base | - | non-tool | `DEFAULT_OR_PROTECTED` |
| `ChatGPT/Coach-Plus-Product-QA-20261202` | chatgpt | `MM/development` | `40654e4` | none | 0 / 75 | 0 | `INVALID (chatgpt-*)` | `RETIREMENT_CANDIDATE_INVALID_NAME` (requires founder authorization) |
| `ChatGPT/coach-plus-comprehensive-qa` | chatgpt | `MM/development` | `68b85ed` | #121 | 21 / 75 | 11 | `INVALID (chatgpt-*)` | `BLOCKED_OPEN_PR_INVALID_NAME` |
| `qa/vercel-browser-suite-2026-12-02` | - | `main` | `0652a86` | #123 | 15 / 0 | 10 | non-tool | `BLOCKED_OPEN_PR` |
| `qa/vercel-real-browser-tests-2026-12-02` | - | `main` | `3cfbb90` | #125 | 10 / 0 | 4 | non-tool | `BLOCKED_OPEN_PR` |

### 4. `appsworld2027/studio-garage`
- Tool counts (cap `3`): `chatgpt`=0/3, `Gemini`=0/3, `Claude`=0/3 | Naming violations: none

| Branch | Tool | Parent | Head SHA | Open PR | Ahead / Behind | Files | Naming | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `main` | - | `main` | `25cea93` | none | base | - | non-tool | `DEFAULT_OR_PROTECTED` |
| `governance/zero-unmerged-branches-main-20261130` | - | `main` | `ea1199f` | none | 0 / 1 | 0 | non-tool | `MERGED_RETIREMENT_CANDIDATE` (requires founder authorization) |
| `maintenance/mirror-reconciliation-20261129` | - | `main` | `a9a0b91` | none | 1 / 6 | 1 | non-tool | `RETAIN_DIVERGED_UNIQUE_WORK` |

## Required Follow-Up Outside This PR
- No branches were deleted (founder authorization required under `BRANCH_MANAGEMENT.md` §5).
- Caller repositories (`ai-org-studio`, `Parent-plus-`, `studio-garage`) should point their `branch-policy.yml` workflow to `appsworld2027/parent-plus-ai-org/.github/workflows/reusable-branch-policy.yml@main` once this PR lands on `main`.
- `appsworld2027/Parent-plus-` should resolve `#121` (`ChatGPT/coach-plus-comprehensive-qa`) and retire merged/invalid `ChatGPT/*` refs only with founder authorization.
