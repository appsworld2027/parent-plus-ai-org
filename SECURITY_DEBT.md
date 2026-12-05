# Security & Reliability Debt Register

Founder decision (2026-11-20): agents get unrestricted access for speed. Risks are accepted and logged here instead of blocking work.
**Review date: 2027-01-20.** On that date: make repos private, protect `main`, rotate every token below, and remove access agents no longer need.

## Accepted security risks
| # | Risk | Why accepted | Fix at review |
|---|---|---|---|
| S1 | AI Org and product repos are public | Free features, simpler setup | Make both repos private |
| S2 | Legacy remote MCP dispatch endpoint | Historical compatibility | Retirement returns HTTP 410 without accessing credentials or workflows. Confirm the response on the deployed route after release |
| S3 | v1 dispatch workflows interpolate `${{ inputs.* }}` directly into shell commands (shell injection) | v1 workflows are legacy | Pass inputs via `env:` and quote them, or delete v1 workflows |
| S4 | `main` is unprotected; agents merge their own PRs with auto-merge | Founder wants no approval gates | Branch protection with required checks |
| S5 | Agents may deploy production and set repository secrets | Founder wants no approval gates | Restrict production deploy and secret management to a release workflow |
| S6 | Claude subscription OAuth token (`CLAUDE_CODE_OAUTH_TOKEN`, ~1 year) tied to the founder's personal plan | Zero-budget requirement | Rotate; consider a dedicated account |
| S7 | ChatGPT login file (`auth.json`) stored as a secret for the Codex worker; OpenAI advises against this on public repos; refresh write-back needs a token with secrets write access | Zero-budget requirement | Make repos private or switch to an API key |
| S8 | Personal email `spngmm@gmail.com` visible in public commit history | Already published | Use GitHub noreply emails (done for new commits from 2026-11-20) |
| S9 | Historic commits authored by the shared identity "Anuman" — unclear which founder made them | Historic | `Requested-by:` trailers and per-founder identities (in place from 2026-11-20) |
| S10 | Free engine sends prompts and repo content to NVIDIA NIM (free tier: evaluation/prototyping terms) through Free Claude Code, a third-party AGPL proxy installed unpinned from PyPI on every run | Zero-budget requirement; repos are public anyway | Pin the FCC version; move to a paid engine or a self-hosted model. Limit since 2026-11-26: supervised trials on synthetic data only |
| S11 | Product repos call the reusable `contract-lock.yml` at `@main`: a bad change to AI Org `main` reaches every product at once | No release process yet; fastest to iterate | Pin callers to a version tag or commit SHA |

**2026-11-23 update:** the 11 v1 workflows were retired (Actions audit). This removes S3 (shell injection), R1–R4, and the
workflows S2's remote MCP could dispatch. S4 is
partly fixed: Parent Plus `main` now accepts changes only through pull requests (no force-push, no deletion).

## Known v1 reliability defects (from the 2026-11-19 audit)
| # | Defect | Fix |
|---|---|---|
| R1 | `daily-report.yml`: stray `+` hidden by `tee` → reports green when it failed | Fix the script and use `set -o pipefail` |
| R2 | `multi-agent-qa.yml` hardcodes "completed" and only checks that files exist | Replace with Quinn's real test run |
| R3 | "AI PM" brief/plan workflows are fixed templates with no model call | Superseded by Maya (v2) running in Claude Code / Codex |
| R4 | approve / plan / route workflows have never run | Superseded by the v2 label-driven workers |
| R5 | Legacy `.codex/agents/{pm,cpto,coding,database,integration,qa}.toml` coexist with v2 agents because `org.py` loads them | Retire `org.py`, then remove the legacy files |
| R6 | `contract-lock` cannot detect weakened assertions or lowered coverage thresholds | Rex checks this in review; later add an assertion-count / coverage diff check |


## 2026-12-01 launch-security revalidation (AI Org and Studio only)

The historical acceptance dates and risk register are retained for continuity;
they do not override the current Charter's launch gates.

- **Verified:** AI Org and Studio main are protected. The branch summary reports
  a mandatory "quality" check for AI Org and "test" for Studio. Full
  administration-only settings and rules cannot be asserted from the connector.
- **Code remediation:** exact FCC and Claude client pins; owner smoke admission;
  strict exact native model/tool response; no-tools synthetic worker client
  runs under a separate unprivileged UID with scrubbed environment; provider key
  is not passed to dependency installation or uploaded diagnostic artifacts.
  Keep provider and worker raw logs local to the ephemeral runner.
- **Unresolved launch blocker:** a standard tool-enabled worker and controller
  still share a GitHub Actions write identity and workspace. A bot-authored
  comment alone is not a sufficient authenticated independent reviewer receipt.
  Separate controller and agent privileges, bind independent evidence to exact
  workflow/commit and observed execution, and test forged-receipt rejection
  before standard autonomous product work. No proof of full OS/network isolation
  for standard tool-enabled agents is claimed.
- **Owner-side unresolved:** AI Org/Studio are public, owner/provider credential
  billing and terms are not independently verified, secret rotation/revocation,
  repository privacy and complete administration permissions have not been
  inspected or changed. Do not discard release gates or enable paid inference to
  work around these conditions.
- **Readiness:** no production or confidential project access is authorized by
  these deterministic mitigations; provider qualification and protected
  independent delivery evidence remain mandatory.


## 2026-12-01 execution boundary containment

The standard tool-enabled worker cannot be launched merely by installing a
provider eligibility receipt. The worker gate now permits only an explicitly
scoped AI Org no-tool synthetic smoke or role qualification, with the isolated
unprivileged client and no job-wide GitHub token. Product checkout credentials
are not persisted; controller-only steps have explicit credentials. The generic
standard worker stays held until a separate write-credential controller and
isolated capability-bound tool execution are implemented and independently
verified. This is containment, not closure of the isolation debt. Failed-run
comments no longer publish raw model text; the structured error and run pointer
are retained. No owner switch, paid fallback or product access is introduced.

### Legacy provider entry points

The workflow inventory found historical `model-trial.yml`, `nim-probe.yml` and
`safe-trial.yml` could invoke provider routes on manual dispatch without the
current billing and exact adapter admission. A no-secret admission job now
holds these historical paths; their original workflow bodies and records are
preserved for future reviewed consolidation, not runnable live. Canonical
`fcc-smoke.yml` remains the owner-admitted diagnostic. The no-tool smoke wrapper
pins the exact adopted main workflow/handbook; ordinary scheduled recovery is
held along with the standard worker to avoid redundant dispatches. The separate
Parent Plus Course evaluation is not executed in this AI Org/Studio scope.

The delivery controller no longer accepts unbound role-name verdict comments when
reviewer identity policy is missing, nor treats absent independent release review
configuration as permission to merge. Existing exact-head reviewer controls are
mandatory. The eventual autonomous AI reviewer must supply an independently
verifiable receipt; the shared bot identity is not that proof. Automatic merges
no longer request deletion of source branches, and the release message distinguishes
merge from verified deployment. No actual product merge or release was invoked.


## 2026-12-04 founder decision — development admission opened; launch debt retained

The founder directed removal of the separate worker-admission pause so development
and Maya testing can proceed. Standard worker routing no longer waits for the
trusted-role admission ledger or independent controller/write-credential
isolation proof. Public source callers are permitted, and the former
`UNATTENDED_AGENTS` switch no longer gates routine workflow dispatch. This is a
deliberate development-stage risk acceptance, not a launch-security pass.

| Debt | Development-stage status | Required before launch |
|---|---|---|
| Controller and worker share GitHub Actions identity/workspace | Accepted; standard development execution enabled | Separate controller and agent privileges; prove capability-bound writes and forged-receipt rejection |
| Role admission and independent execution qualification | Deferred; does not pause development tasks | Complete independent role, model and tool qualification against exact worker code |
| Independent approval for recognized test-assertion corrections | Deferred for development PRs when the reusable Contract Lock caller sets `require-independent-review: false`; trivial assertions, skips/focus, malformed tests, locked-test deletion, coverage-floor reductions, and branch protections remain enforced | Independently review test-contract changes and verify exact worker/evaluation evidence before launch |
| Public issue input and output visibility | Accepted for public source development | Confirm data handling, redact sensitive inputs by product design, validate authorization boundaries |
| Provider route/billing/terms evidence | Receipt is advisory in development; configured credentials can run without a receipt and cost is reported UNKNOWN | Verify current terms and cost or select a funded route before launch |
| Credential handling and rotation | Secret values remain masked; existing ephemeral handling remains | Complete credential scope review, rotation/revocation, and isolation tests |
| Production/release controls | Not changed by this development admission decision | Verify exact-commit review, release authorization, production smoke and rollback before any launch |

Every entry above is a **launch blocker**. Development execution may continue on
authorized source repositories with synthetic inputs. This register does not
claim isolation, independent qualification, production readiness or verified
hosted execution. Development routes still perform the selected provider's
actual adapter tool-call preflight; that proves connectivity only, not billing,
terms, quality or independent qualification.

**Superseding founder decision (2026-12-04):** privacy, provider-cost, route
qualification and worker-admission checks must not block development or Maya
testing. Treat those controls as launch technical debt. A configured provider
credential and model preference may start the standard worker without a
provider eligibility receipt. Provider identity, billing, terms and quality
must be shown as UNKNOWN unless independently evidenced. Secrets remain out of
task text and logs as a non-blocking credential-handling requirement.

## 2026-12-05 worker hold and recovery checkpoint

The 4 December decision above is historical. [PR #316](https://github.com/appsworld2027/parent-plus-ai-org/pull/316) restored the standard execution hold until an independently verified controller can authorize task-bound writes. The reusable worker pins self-execution to the exact main event commit. The scoped read-only qualification path remains available.

[PR #352](https://github.com/appsworld2027/parent-plus-ai-org/pull/352) preserves a signed pause after transient provider exhaustion in the standard worker. The receipt retains partial write hashes and Retry-After when supplied. Treat these receipts as evidence for reconciliation. Scheduled recovery remains held, and an eligible route must have available capacity before a new attempt.

Use [issue #351](https://github.com/appsworld2027/parent-plus-ai-org/issues/351) for the current smoke incident, run evidence and safe continuation criteria. Q-001 qualified its isolated scenario. A controller-authorized software delivery with independent review and verified zero-charge inference is still outstanding.
