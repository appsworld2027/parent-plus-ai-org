# Q-001 isolated synthetic qualification

The active workflow is [`.github/workflows/q001-isolated.yml`](../../.github/workflows/q001-isolated.yml). It is manually dispatched from `main` by `appsworld2027`, but the builder, reviewer and evidence checks run automatically. The workflow is serialized, accepts only the first attempt, pins every checkout to `github.sha`, and binds both signed receipts to the same `github.run_id`, `github.sha` and `github.run_attempt`. It never changes the role-admission ledger.

The `q001-builder` environment must contain `Q001_OPENROUTER_FREE_KEY` and `Q001_CONTROLLER_SIGNING_KEY`. The `q001-reviewer` environment must contain `Q001_GROQ_FREE_KEY` and the identical `Q001_CONTROLLER_SIGNING_KEY`. Do not reuse a multi-provider credential. The workflow checks for non-empty values without printing them. The reviewer verifies the builder's signature with its own environment key, which proves the two configured signing keys match without exposing either value.

Before the builder runs, the workflow validates the unexpired provider registry, checks the exact OpenRouter model against its current anonymous zero-price/tool catalogue, and checks that the exact Groq model is available to the dedicated reviewer credential. These checks do not perform inference. The Groq model-list endpoint does not expose billing records, so actual provider billing remains **UNKNOWN**; never interpret a `:free` suffix or registry entry as proof of a particular request's zero billing.

Both environments must remain restricted to `main`. The current environment configuration is verified separately through GitHub's environment API; secret names and values are deliberately not emitted in logs. There are no reviewer gates or wait timers. Environment secrets are isolated by job, and an attempt after the first fails before inference. A workflow rerun is not a new qualification attempt.

The fixture is synthetic and read-only. A passing Q-001 run is an objective qualification result, not role admission, billing proof, or evidence of autonomous feature delivery. The builder has no tools, write access or repository mutation authority; the independent reviewer uses a different model family and produces a signed evaluation receipt tied to the builder receipt and exact provider request IDs.

The old `q001-workflow.yml.example` is retained as a pointer to the active workflow. Its former manual run-ID/SHA variables and environment-approval steps are obsolete.
