# Legacy response and delivery standard — superseded

> This historical path points to the current [Founder Operating Charter](FOUNDER_OPERATING_CHARTER.md) and [founder response standard](standards/FOUNDER_RESPONSE.md). Both apply across AI tools.

The test classification and evidence conventions below remain useful as general documentation guidance only. They do not authorize any retired execution tool or override current project policy.

For every authorized product change, classify coverage as Master feature → Feature → Sub-feature → User journey → Happy flow, Negative flow, Edge case, and Acceptance test. Also report technical coverage for frontend, backend/API, database schema, procedures/functions/triggers, authentication/authorization, integrations, jobs/queues, configuration, observability, security/privacy, deployment and rollback.

For every authorized test execution, create or update testing/test-matrix.csv (and testing/test-matrix.xlsx when XLSX generation is available). Organize rows by Happy flow, Negative, Validation, Boundary, Edge case, Regression, Integration, API contract, Database, Migration, Authorization/Security, Privacy/Safety, Performance, Load, Stress, Reliability/Resilience, Recovery/Rollback, Accessibility/Usability, Cross-device, and Chaos/Failure-injection. Never mark PASS without execution evidence; use PASS, FAIL, BLOCKED, NOT RUN or NOT APPLICABLE. Include test ID, feature hierarchy, preconditions, steps, input, expected/actual result, evidence, status, issue ID, environment, commit SHA and date.

Use exact file paths, PR/issue/workflow URLs, command results and commit SHAs. Separate local tests from hosted CI. Do not invent results. Preserve existing work, avoid destructive operations, keep product/AI-organization/infrastructure changes separate, and stop only for a genuine blocker, unavailable access, destructive/paid authorization, or material founder conflict.

Every completion response should link relevant founder-readable test/product/architecture evidence where available. Routine planning, role assignment, implementation, testing, reporting, and quality gates are autonomous within the approved scope; involve founders only for product direction, material conflicts, external spend, credentials/secrets, production, destructive actions, or legal/privacy/compliance decisions.
