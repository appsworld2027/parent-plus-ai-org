# Main-only Actions consolidation synchronized into retained integration

Main PR #205 merged at `2155e215a2f09132e57640b9e77167da556070c2`. Integration #204 already merged at `d521d246c4424318c4cc3219e5770334e3343e4b`. Only workflow maintenance and read-only CI scripts/tests changed in main; #188 operational/runtime HOLD not lifted. Compare every changed path from prior main against integration:

| Path | Main blob | Integration blob | Resolution |
|---|---|---|---|
| `.github/workflows/frontier-concept.yml` | absent | absent | DELETED_BOTH |
| `.github/workflows/frontier-iris.yml` | absent | absent | DELETED_BOTH |
| `.github/workflows/frontier-plan-tests.yml` | absent | absent | DELETED_BOTH |
| `.github/workflows/frontier-planning.yml` | absent | absent | DELETED_BOTH |
| `.github/workflows/frontier-receipts.yml` | absent | absent | DELETED_BOTH |
| `.github/workflows/quality.yml` | 75337789dfcf7297a1bec5303e9e87d09a715d89 | d825230085929c0df2c25736f5cacae1828b7f49 | EVOLVED |
| `package.json` | 6797c78b97148525664489152355ee74bbf49f9d | 24e081f0e32f2e4b83c3ebb834c6d979088b861d | EVOLVED |
| `scripts/ci-scope.mjs` | 26efe0494168950fe9f63e189c80738844d9d3fa | 26efe0494168950fe9f63e189c80738844d9d3fa | EXACT |
| `scripts/repository-inventory.mjs` | d4986393c026cb321da9bcdeea38869fbc32853a | d4986393c026cb321da9bcdeea38869fbc32853a | EXACT |
| `tests/ci-scope.test.mjs` | 855a9304aab73c963d399184737ea885f8f2a338 | 338f39ea31a93e699992c057c16c0f2bbc030b8c | EVOLVED |
| `tests/repository-inventory.test.mjs` | 9da90fe5bb83947b11734642a6ab0380b6c59e8a | 9da90fe5bb83947b11734642a6ab0380b6c59e8a | EXACT |

Actual main changes: five shared workflow deletions, three exact common CI script/test blobs, three evolved but source-reconciled paths. The integrated quality workflow preserves all main check jobs and adds the already tested isolated candidate-only recovery/FCC/preflight gates. Both package manifests register identical new audit/scope tests; retain the larger integration test suite. Main scope test additions are included by asserting all five workflow paths absent and preserving integration-only guard assertions. Exact main merge parent retained, not a blind history-only claim. All gates re-run on the combined candidate before merging. Temporary action-write job strictly allowlisted five exact IDs, only while both canonical trees lack the paths and no run/dependency exists; removed before PR merge. The two canonical branches remain distinct because #188 still holds unqualified runtime/operational adoption.

Concurrent policy synchronization: main `3d1914ee39ced8d23e527849739e8d80e83e6a4f` and integration `2db183f761cc8d42a40b84cbc6b949902de2a7ef` both independently added identical mandatory branch-policy clauses to AGENTS, charter and PR template; BRANCH_MANAGEMENT and PR template blobs match exactly; integration versions of AGENTS and charter preserve the same new clauses and existing integration-specific content. The integration tree is the basis, and the two-parent commit retains both histories. No policy change or source/runtime mutation.

## Read-back and cleanup disposition

Hosted read-only inventory (run 46385881727, job 141736227330): all 63 current branch heads are ancestors of the synchronization candidate; registry 95 registered / 18 active / 77 disabled historical; 17 tracked both parents plus 1 candidate-only Course workflow, zero orphan. Five exact superseded IDs are absent from the complete paginated registry, not merely disabled. The scoped write job failed closed during its preflight before reporting any write success; because all five already disappeared from enumeration, no explicit disable is needed. Removed temporary write-enabled job before integration. Exact results and full registered workflow/branch inventory are in actions-registry.json. Main workflow-only push checks 46385309322, 46385309222, 46385309292 succeeded. Main governance-only update mirror and dashboard also succeeded.
