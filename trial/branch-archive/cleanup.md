# Branch cleanup review (historical)

**Superseded by [current deletion readiness](deletion-readiness.md). Do not use this historical table to authorize deletion.** Original recorded source heads are retained below.

This review covers the source branches present when the parallel consolidation was built. Confirm the listed head SHA and check for new dependencies immediately before deleting any ref.

Every listed source commit is reachable from this consolidation branch. Trial versions are recoverable from the [branch archive](README.md). The original main branch and this consolidation branch are retained.

| Source branch | Verified head | Open PRs using the branch | Cleanup status |
|---|---|---|---|
| `ai/contract-f010-quality-drift` | `229d47675217a1f640ef88a41b97c28117988657` | None | Deletion candidate |
| `ai/controller-atomic-routing-20261128` | `922ffe461572ef1e8cb1db164235c0463581da21` | None | Deletion candidate |
| `ai/frontier-database-evaluator-20261127` | `2f29db417e2570fa024271be7ec391d1bf82f46a` | [#146](https://github.com/appsworld2027/parent-plus-ai-org/pull/146) | Keep while PR is open |
| `audit/f010-free-alternative-20261129` | `f860343e1a46bfc10b4cbb28278084eb19cd9811` | None | Deletion candidate |
| `audit/f010-independent-red-probes-20261129` | `706e2c0146a1c9d402eea3db04581257ed1b891b` | [#179](https://github.com/appsworld2027/parent-plus-ai-org/pull/179) | Keep while PR is open |
| `audit/f010-kilo-dev-proof-20261129` | `056facd2c24b7d38876795a3e4ffdc7a135296e1` | [#182](https://github.com/appsworld2027/parent-plus-ai-org/pull/182), [#181](https://github.com/appsworld2027/parent-plus-ai-org/pull/181) | Keep while PR is open |
| `audit/f010-kilo-native-adapter-20261129` | `629987c832e073c2bb8f3330d949411bf642b578` | [#182](https://github.com/appsworld2027/parent-plus-ai-org/pull/182) | Keep while PR is open |
| `audit/f010-maya-20b-qualification-20261128` | `d45ce7df872fc05348adbb4c1c5cafff3db2154d` | None | Deletion candidate |
| `audit/f010-pilot-20261128` | `1738fa8027e094c95aeb944916668588799123fe` | [#181](https://github.com/appsworld2027/parent-plus-ai-org/pull/181), [#179](https://github.com/appsworld2027/parent-plus-ai-org/pull/179), [#175](https://github.com/appsworld2027/parent-plus-ai-org/pull/175) | Keep while PR is open |
| `audit/gemini-canonical-router-policy-20261128` | `5ec936bac742304819c756c9ffc2bf8a052ee02f` | [#174](https://github.com/appsworld2027/parent-plus-ai-org/pull/174) | Keep while PR is open |
| `audit/gemini-founder-sync-20261128` | `a7b3530b2f3b0e15b5dd0d9ed04e0c80a070e079` | [#169](https://github.com/appsworld2027/parent-plus-ai-org/pull/169) | Keep while PR is open |
| `audit/gemini-integrated-nonsecurity-20261128` | `3871fb5639cb345809e2bd98465ba6a637938a03` | [#171](https://github.com/appsworld2027/parent-plus-ai-org/pull/171), [#168](https://github.com/appsworld2027/parent-plus-ai-org/pull/168) | Keep while PR is open |
| `audit/gemini-portable-contract-20261128` | `c62281f8de867a2406396a34e07c45b54259cec1` | None | Deletion candidate |
| `audit/gemini-product-path-20261128` | `ece8c6d35cf17f4762679c339191865ae56a076e` | [#173](https://github.com/appsworld2027/parent-plus-ai-org/pull/173), [#171](https://github.com/appsworld2027/parent-plus-ai-org/pull/171) | Keep while PR is open |
| `audit/gemini-programme-recovery-20261129` | `83615e69a3574f458119487f93c30e4ada77d499` | [#180](https://github.com/appsworld2027/parent-plus-ai-org/pull/180) | Keep while PR is open |
| `audit/gemini-quality-evidence-20261128` | `38840fe415205df790621fc66974983ee6ae2ed1` | None | Deletion candidate |
| `audit/gemini-registry-interoperability-20261128` | `fbca760558a1afc065241a8d4bef405ee4c221e5` | [#174](https://github.com/appsworld2027/parent-plus-ai-org/pull/174), [#173](https://github.com/appsworld2027/parent-plus-ai-org/pull/173) | Keep while PR is open |
| `audit/gemini-runtime-policy-alignment` | `9e7bdb1d228b5033a6760adf79acbbef84f691d2` | [#165](https://github.com/appsworld2027/parent-plus-ai-org/pull/165) | Keep while PR is open |
| `audit/runtime-completion-20261128` | `4d066707e5644c16fa4ea298930921ae8783bffc` | [#172](https://github.com/appsworld2027/parent-plus-ai-org/pull/172) | Keep while PR is open |
| `audit/runtime-merge-verification-20261130` | `c5c8c57946ef36b2d8ed4ef2b8dfd2d3f57bdd02` | [#187](https://github.com/appsworld2027/parent-plus-ai-org/pull/187) | Keep while PR is open |
| `feat/frontier-integration-evaluator-20261127` | `d0e924aeb66547a808b37dde7f5367b31e1577d3` | [#143](https://github.com/appsworld2027/parent-plus-ai-org/pull/143), [#142](https://github.com/appsworld2027/parent-plus-ai-org/pull/142) | Keep while PR is open |
| `feat/frontier-pilot-isolated-harness-20261127` | `e7475ef0537d588ede2d528dc493b39d8ebb1c98` | [#130](https://github.com/appsworld2027/parent-plus-ai-org/pull/130) | Keep while PR is open |
| `feat/frontier-review-evaluator-20261127` | `3ed337eacf1ad54b507e9616c3ce674a8db8ca52` | [#139](https://github.com/appsworld2027/parent-plus-ai-org/pull/139) | Keep while PR is open |
| `fix/stage-method-enforcement-20261128` | `b7aa9319b6c136a6acf142b0f9c199ffe8c39ab5` | [#163](https://github.com/appsworld2027/parent-plus-ai-org/pull/163) | Keep while PR is open |
| `maintenance/verified-f010-contract-lock-20261129` | `974eac5861e5f1b397c1c2bb733d7de87898f95b` | None | Deletion candidate |
| `maintenance/verified-runtime-integration-20261129` | `ebaa91ec380a2410aee14cbfc363b20e88700ba4` | [#187](https://github.com/appsworld2027/parent-plus-ai-org/pull/187), [#185](https://github.com/appsworld2027/parent-plus-ai-org/pull/185) | Keep while PR is open |
| `review/course-doc-preflight-20261128` | `158e8add79363b3a5ea4ce62efee4ec7cb1fe79e` | None | Deletion candidate |
| `review/course-pilot-harness-20261127` | `cba56a0b7e39d789d457832ea80f762162c123a6` | None | Candidate after Course preflight branch is removed |
| `review/frontier-admission-20261127` | `ccef1b77dc7f9ca8c3ec3e0dc26bb6a59b39074b` | None | Deletion candidate |
| `review/frontier-artifact-harness-20261127` | `83f44ae6aee980349089d76e6aa6d62721faf610` | None | Deletion candidate |
| `review/frontier-dev-artifact-20261127` | `b2f78aeaf3306c7a24528f843e73cf65a69bf9a9` | None | Deletion candidate |
| `review/frontier-nim-lifecycle-20261128` | `3abf3b39813df9478b2add80024788d5f52e1b9b` | [#151](https://github.com/appsworld2027/parent-plus-ai-org/pull/151) | Keep while PR is open |
| `review/frontier-quinn-artifact-20261127` | `f80ebbc3d7382ae5ebb0627ce7c2e6a19bf82dc2` | None | Deletion candidate |
| `review/frontier-ravi-artifact-20261127` | `3369e1755246d7eb8b0f6e2156d4caf6e0040e54` | [#142](https://github.com/appsworld2027/parent-plus-ai-org/pull/142) | Keep while PR is open |
| `review/frontier-ravi-evaluator-20261127` | `0a64f574a1d4a7033d30d6478e3790d3c304b86b` | [#143](https://github.com/appsworld2027/parent-plus-ai-org/pull/143) | Keep while PR is open |
| `review/frontier-rex-artifact-20261127` | `093ea4b9ca6735a6db44188519b2b668783dcde0` | None | Deletion candidate |
| `review/frontier-role-evaluators-20261127` | `9615cc466bdd0b1ba416b0a0fda3c921d179a596` | None | Deletion candidate |
| `review/frontier-sam-artifact-20261127` | `7fa0eb5d446e44401fc57eff322c682f93784744` | [#139](https://github.com/appsworld2027/parent-plus-ai-org/pull/139) | Keep while PR is open |
| `review/frontier-tara-artifact-20261127` | `fc2bbba627fb634717fdb85986b9932e278a30df` | None | Deletion candidate |
| `review/frontier-tara-nim-20261127` | `5d4861976ddda2ecfa327e87202d24143a6d297a` | [#146](https://github.com/appsworld2027/parent-plus-ai-org/pull/146) | Keep while PR is open |
| `review/integrated-qualification-20261128` | `8301d3e7ecb507764acb0225df349506aaa8e7ef` | [#152](https://github.com/appsworld2027/parent-plus-ai-org/pull/152) | Keep while PR is open |
| `review/nim-alternate-review-20261128` | `87815da83f8be750fe483c0dc6b6619996d3c17b` | [#177](https://github.com/appsworld2027/parent-plus-ai-org/pull/177), [#176](https://github.com/appsworld2027/parent-plus-ai-org/pull/176) | Keep while PR is open |
| `review/nim-glm-exact-review-20261128` | `dc2103aaca5d9e1fd22239f8fe835106338ebaed` | [#178](https://github.com/appsworld2027/parent-plus-ai-org/pull/178), [#177](https://github.com/appsworld2027/parent-plus-ai-org/pull/177) | Keep while PR is open |
| `review/nim-hybrid-planning-20261128` | `2de0edf5503d020096c109afb751032c247dead0` | [#159](https://github.com/appsworld2027/parent-plus-ai-org/pull/159), [#158](https://github.com/appsworld2027/parent-plus-ai-org/pull/158) | Keep while PR is open |
| `review/nim-minimax-review-20261128` | `de58e2a82907a3fbfa8f0dfc174857ea789768fc` | [#176](https://github.com/appsworld2027/parent-plus-ai-org/pull/176), [#162](https://github.com/appsworld2027/parent-plus-ai-org/pull/162) | Keep while PR is open |
| `review/nim-per-file-20261128` | `da5d190603974f9335647750dc58a48bbdcee32c` | [#158](https://github.com/appsworld2027/parent-plus-ai-org/pull/158), [#157](https://github.com/appsworld2027/parent-plus-ai-org/pull/157) | Keep while PR is open |
| `review/nim-role-screens-20261128` | `415aff1a02cfd602415921ce5fa80c2e4b5c903e` | [#157](https://github.com/appsworld2027/parent-plus-ai-org/pull/157), [#153](https://github.com/appsworld2027/parent-plus-ai-org/pull/153) | Keep while PR is open |
| `review/nim-ultra-exact-review-20261128` | `c8bdb260dbf3ee3fa09614de0f27f4651ed8434b` | [#162](https://github.com/appsworld2027/parent-plus-ai-org/pull/162), [#160](https://github.com/appsworld2027/parent-plus-ai-org/pull/160) | Keep while PR is open |
| `review/nim-ultra-mistral-20261128` | `03398e98b312077328b40ac3b355cac208b05654` | [#160](https://github.com/appsworld2027/parent-plus-ai-org/pull/160), [#159](https://github.com/appsworld2027/parent-plus-ai-org/pull/159) | Keep while PR is open |
| `review/openrouter-free-exact-review-20261128` | `54d81f24262bff24b0c9c58c3a3a2092f1ebfdf9` | [#178](https://github.com/appsworld2027/parent-plus-ai-org/pull/178) | Keep while PR is open |
