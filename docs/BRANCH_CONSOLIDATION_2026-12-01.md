# AI Org branch consolidation, 1 December 2026

The receiving branch is `chatgpt`, based on `main` at `be4940a957d9b85cfe75d959dc145bee56181c93`. This register records the remote source tips and their relationship to integration commit `1e27bf2a8b366edef357e4548f56129c25e40f4c`. The global policy changes are reviewed separately in [PR #253](https://github.com/appsworld2027/parent-plus-ai-org/pull/253).

| Remote source | Snapshot SHA | Status against the integration commit |
| --- | --- | --- |
| `archive/retain-ai-org-source-20261130` | `7a26e5ec01b5491f0b0a5b8f1bf96ce9084d301d` | Contained in main |
| `feat/frontier-fcc-offline-controlled-gateway` | `052aeed3acd791266af3ee3c7a122edd63b8d6db` | Contained in main |
| `feat/kilo-fcc-adapter-20261201` | `05f85504a81dd0919c7b0b6adf7fcb6be3ffb897` | Conflict in `governance/MULTI_PROVIDER_QUALIFICATION.md`, `tests/multi-provider-free-smoke.test.mjs`, `tests/test_multi_provider_controlled.py`, `trial/frontier-fcc-offline/README.md`, `trial/frontier-fcc-offline/controlled.py` |
| `feat/kilo-nemotron-fcc-20261201` | `a52d8e64f5f6cd35d0385eca5bd4f507095c6dec` | Conflict in `governance/AUTONOMY_POLICY.json`, `governance/decisions/LOG.md`, `trial/frontier-fcc-offline/controlled.py` |
| `feat/multi-provider-free-smoke-20261201` | `497b2dde5a91239d7c1f25ef0327afb0d7b2fbc6` | Conflict in `governance/MULTI_PROVIDER_QUALIFICATION.md`, `governance/decisions/LOG.md`, `package.json`, `scripts/free-provider-smoke.mjs`, `tests/multi-provider-free-smoke.test.mjs` |
| `feat/parent-plus-synthetic-pilot-isolation` | `3b551665e38a3df3349f207e4903f7699850579d` | Contained in main |
| `fix/cezar-init-live-guard-20261201` | `a201b412deb92f8a30a1986568b51facc28e2c83` | Merged into chatgpt |
| `fix/controlled-fcc-groq-usage-20261201` | `229d732d87ae0e7ebd38e70467b866fd3fc7b3a3` | Contained in main |
| `fix/controlled-fcc-user-agent-20261201` | `2231c08fc5d1812378deaeeadff74944703e2259` | Contained in main |
| `fix/controller-write-staging-proof` | `4c53ffae5a05f10ad826516319fe64d99d2c4227` | Contained in main |
| `fix/discovery-builder-only-kilo-429-20261201` | `86bc9314a871b9d5afc74f904b2b4e5e509e7561` | Contained in main |
| `fix/discovery-context-size-20261201` | `e0c3a68ffe14f83ccfbc733869a39b41fb6af5b4` | Contained in main |
| `fix/isolated-worker-controller-proof` | `7c9631ef67af932fff97d42d4caaee247dd955b4` | Contained in main |
| `fix/kilo-fcc-diagnostics-20261201` | `ded07793628458252a156aa9e06683988c60dfdd` | Conflict in `tests/test_multi_provider_controlled.py`, `trial/frontier-fcc-offline/controlled.py` |
| `fix/kilo-fcc-terminal-chunk-20261201` | `d7f17ee334210db8efece8839c3390d684bbc7ea` | Conflict in `tests/test_multi_provider_controlled.py`, `trial/frontier-fcc-offline/controlled.py` |
| `fix/kilo-terminal-delta-single-model-20261201` | `bacfbb8445d053bf2b145e1bdcfc54d1b4b58044` | Conflict in `trial/frontier-fcc-offline/controlled.py` |
| `fix/kilo-tool-smoke-diagnostics-20261201` | `d289982c3ec977b4fec0f820cffa6a8a7066d1f2` | Conflict in `tests/multi-provider-free-smoke.test.mjs` |
| `fix/launch-evidence-admission-20261201` | `84eb5ddfac0403d0c9354fb12e20d3676fdf4abc` | Contained in main |
| `fix/launch-qualification-recovery-boundary-20261201` | `31e9fc9af8007ba8a0b2126789810f7e1b93366a` | Contained in main |
| `fix/legacy-provider-admission-20261201` | `96da910201de4fbb4b3071063afd53cd57043da7` | Contained in main |
| `fix/maya-sequential-preloaded-context-20261201` | `1bd2c4bf5b78fe709d20894c87469838d17ad993` | Contained in main |
| `fix/multi-provider-catalog-response-20261201` | `febb3a376ef82eb832e4b141c6ed23abf3300b8e` | Conflict in `scripts/free-provider-smoke.mjs`, `tests/multi-provider-free-smoke.test.mjs` |
| `fix/pilot-context-read-permissions-20261201` | `ed2320084e0c4b6c2a620a104f66e71798d8948f` | Merged into chatgpt |
| `fix/pilot-discovery-bounded-doc-sessions-20261201` | `a5f1e843d1cd62916783c89b32f2f5a292b2e7c0` | Conflict in `scripts/parent-plus-synthetic-pilot.mjs`, `tests/parent-plus-synthetic-pilot.test.mjs` |
| `fix/pilot-discovery-bounded-doc-sessions-v2-20261201` | `34eb70600bbec72f02b00448f165ee09a2b6220b` | Conflict in `scripts/parent-plus-synthetic-pilot.mjs`, `tests/parent-plus-synthetic-pilot.test.mjs` |
| `fix/pilot-discovery-completion-evidence-20261201` | `69e8c502ffa1e25971e784828230e4887fb85a44` | Merged into chatgpt |
| `fix/pilot-historical-checkout-20261201` | `a2e5a557652b777d73bdb51770a15b778d449ca1` | Conflict in `.github/workflows/parent-plus-synthetic-pilot.yml`, `scripts/parent-plus-synthetic-pilot.mjs`, `tests/parent-plus-synthetic-pilot.test.mjs` |
| `fix/pilot-isolate-full-mode-20261201` | `13bde669a42e9cb3fa657a9fb50d0a78414f3958` | Merged into chatgpt |
| `fix/pilot-isolated-source-branch-20261201` | `362bf1a5302fbed3305f517fc3acc8d588646518` | Merged into chatgpt |
| `fix/pilot-isolation-and-structured-doc-routing-20261201` | `57e0d40f848509fe93c64f6a9c88b7052d9bbcc7` | Conflict in `scripts/parent-plus-synthetic-pilot.mjs` |
| `fix/pilot-preloaded-read-path-20261201` | `6a537895622654413ceafc498bbcbfdf31bc45ab` | Conflict in `scripts/parent-plus-synthetic-pilot.mjs`, `tests/kilo-native-adapter.test.mjs`, `tests/parent-plus-synthetic-pilot.test.mjs` |
| `fix/pilot-preloaded-readonly-tool-20261201` | `9295008ecf32d4677fe111bbc426d4fa93ea3338` | Merged into chatgpt |
| `fix/pilot-scenario-output-budget-20261201` | `f3393075c2e470ad8db90095c68d476f63a50206` | Merged into chatgpt |
| `fix/pilot-token-budget-observability` | `a369f0d0c46d6f18cb1841d71c7f87307bb67127` | Conflict in `scripts/course-pilot/native-adapter.mjs`, `scripts/parent-plus-synthetic-pilot.mjs`, `tests/parent-plus-synthetic-pilot.test.mjs` |
| `fix/pilot-tool-diagnostics-20261201` | `0338273b67fd6e8d50f6ceb5d18befcb2598529f` | Contained in main |
| `fix/pilot-tool-round-shape-20261201` | `2ff6d793c97e1ee48554a7fbed25068335a2fd87` | Contained in main |
| `fix/readonly-report-verify-retry-20261201` | `8f0a1b78c0e725b8818da626b46dc1a97d5edc79` | Contained in main |
| `fix/worker-runtime-boundary-20261201` | `9b59a58b58cc829513b7b8f5368fb9a8c9d70979` | Contained in main |
| `gemini/adapter-identity-and-multi-probe-20261130` | `d88d4ab12076e3df2898fc51caa21df63362c242` | Conflict in `.github/workflows/fcc-smoke.yml`, `tests/workflow-contract.test.mjs` |
| `gemini/audit-pilot-fixes-20261130` | `4e9c3d5d56252383b6ceea5cfd8df6097b06045c` | Contained in main |
| `gemini/fix-qual-harness-20261201` | `738f065732b986cf99a389afc6663541002d5afc` | Contained in main |
| `gemini/groq-qualification-smoke-20261130` | `56d55eeef0692f9a0dfdb98437b5a37bc8496b9d` | Contained in main |
| `gemini/multi-provider-free-fallback-20261130` | `207105624df93df4d4860e39c73f7cb32e29f13a` | Contained in main |
| `gemini/pilot-bounded-discovery-20261201` | `6eb672aabca3ba5df3b4c1b1b694b5d5cd0f9114` | Merged into chatgpt |
| `governance/chat-only-free-only-doc-alignment-20261130` | `17403b403be3017c85d0f8cb7727708440ace68e` | Contained in main |
| `integration/all-branches-20261130` | `7a26e5ec01b5491f0b0a5b8f1bf96ce9084d301d` | Contained in main |
| `main` | `be4940a957d9b85cfe75d959dc145bee56181c93` | Contained in main |

Verification includes the local quality suite for the preceding integration snapshot, plus 26 passing focused tests for the final pilot and Kilo adapter changes. The isolated-source conflict was resolved by retaining the test's stricter prohibition on Git writes. The Gemini preloaded discovery conflict retained the existing cumulative test coverage.

The context-permissions branch is covered by the existing verified per-document worker probes. The preloaded-read-only branch adds an adapter check that omits Read for controller-preloaded files while retaining the current completion budget. Its targeted tests passed. A separate preloaded-read-path branch also changes the worker policy schema and needs compatibility review across all its callers.

For the pending branches, compare conflicting files with the current implementation by responsibility, preserve distinct changes, and verify the combined tree before updating the remote. Recheck the current remote source SHAs before reporting a complete merge. Source branch cleanup requires explicit authorization under the branch preservation policy.
