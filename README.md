# AI development organization

GitHub Actions is the canonical unattended orchestration layer. Cezar is retained for mock/dry-run experiments only; Superpowers is vendored for stage-specific engineering methods. See `AUTOMATION.md`.

Runtime prerequisites: Node.js 22+ (CI uses Node 24), Python 3.11+ (`tomllib` and `StrEnum`), npm and Git. Python 3.10 is unsupported for legacy offline tests.

Run `python3 -m unittest discover -s tests -v` to verify the framework.
Run `npm run ai:verify` to verify the framework, Cezar pin, Superpowers installation,
workflows and portable automations together.
Run `npm run ai:pilot` for a zero-spend Cezar/Superpowers end-to-end dry run.
Live Cezar cockpit/import are intentionally blocked pending a qualified free-only adapter. Use `npm run ai:dry-run` for the local mock dashboard or `npm run ai:pilot` for mock evaluation only.
Run `python3 org.py demo` to see the synthetic pilot, including the founder conflict and merge gate.
Run `python3 org.py report PATH_TO_LOCAL_LEDGER` to see usage.
Run `python3 org.py daily-report demo/status.json --ledger demo/usage.jsonl` to inspect the legacy demo report. Use [the canonical Founder Dashboard standard](governance/FOUNDER_DASHBOARD.md) for project reporting.
Run `python3 -m unittest tests.test_pilot -v` to validate the independent two-team pilot.

See `MILESTONES.md` for milestone exit criteria and verifiable evidence.

Legacy `org.py` is retained for offline demonstrations and tests, not approved live model execution.

AI Org's model policy is provider-agnostic and free-only: agents may discover, evaluate and use any genuinely free model from any provider. Provider/model preferences are advisory, not allowlists. Paid inference, paid subscriptions, credits, automatic upgrades and paid fallback are prohibited. Each route needs current zero-charge, terms/data, exact-identity, tool-call and adapter qualification evidence. The canonical read-only synthetic worker now resolves any qualified provider/model through a provider-neutral FCC adapter; standard development execution is enabled; controller and write-credential isolation is tracked as pre-launch debt in SECURITY_DEBT.md. Keep production credentials and customer data out of hosted model prompts. GitHub merge enforcement depends on the selected repository plan; a founder verifies current-commit evidence before production release.


Run `python3 org.py gate demo/blocked.json` for an example decision from
supplied QA and CI evidence. This gate exits with status 1 when blocked.
On GitHub, the human merger verifies the evidence and founder identities
against the linked review, workflow run, and decision issue.

---

*Link verification (issue #69): All relative links in this README resolve to existing files as of 2026-11-26.*
