import argparse
from collections import Counter
from datetime import datetime, timezone
import fcntl
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent
CONFIG = json.loads((ROOT / "organization.json").read_text())
FOUNDERS = set(CONFIG["founders"])


def gate(*, commit, qa_commit, ci_commit, qa_pass, ci_pass, conflict, decisions):
    pending = conflict and (
        set(decisions) != FOUNDERS
        or not all(decisions.values())
        or len(set(decisions.values())) != 1
    )
    if pending:
        return "blocked: refer to Ankit and Manu"
    if not commit or commit != qa_commit or commit != ci_commit:
        return "blocked: evidence must match the candidate commit"
    if qa_pass is not True or ci_pass is not True:
        return "blocked: QA and CI must pass"
    return "ready for human merge"


def utc_now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def append(ledger, record):
    ledger.seek(0, 2)
    ledger.write(json.dumps(record) + "\n")
    ledger.flush()


def read_records(ledger):
    ledger.seek(0)
    return [json.loads(line) for line in ledger if line.strip()]


def report(path):
    if not path.exists():
        return {"attempts": 0, "observed_tokens": {}, "missing_usage": 0}
    with path.open() as ledger:
        fcntl.flock(ledger, fcntl.LOCK_SH)
        records = read_records(ledger)
    attempts = {row["id"] for row in records if row["event"] == "started"}
    observed = Counter()
    measured = set()
    for row in records:
        if row["event"] == "finished" and row["usage"]:
            measured.add(row["id"])
            observed.update(row["usage"])
    return {
        "attempts": len(attempts),
        "observed_tokens": dict(observed),
        "missing_usage": len(attempts - measured),
        "billing_basis": "Historical legacy usage only; not evidence of current provider eligibility or zero-charge billing.",
    }


def daily_report(status_path, ledger_path):
    status = json.loads(status_path.read_text())
    usage = report(ledger_path)
    required = {
        "date", "milestone", "completed", "active", "blocked",
        "decisions", "quality", "incremental_spend",
    }
    missing = required - set(status)
    if missing:
        raise ValueError("Missing status fields: " + ", ".join(sorted(missing)))

    def section(title, values):
        lines = ["## " + title]
        lines.extend("- " + value for value in values)
        if not values:
            lines.append("- None")
        return lines

    lines = [
        "# AI organization daily report — " + status["date"],
        "",
        "**Milestone:** " + status["milestone"],
        "",
        *section("Completed", status["completed"]),
        "",
        *section("Active", status["active"]),
        "",
        *section("Blocked", status["blocked"]),
        "",
        *section("Decisions", status["decisions"]),
        "",
        *section("Quality", status["quality"]),
        "",
        "## AI usage",
        "- Attempts: " + str(usage["attempts"]),
        "- Observed tokens: " + json.dumps(usage["observed_tokens"], sort_keys=True),
        "- Attempts missing token measurements: " + str(usage["missing_usage"]),
        "- Incremental spend: " + str(status["incremental_spend"]),
    ]
    return "\n".join(lines) + "\n"


def run(team, role, brief, ledger_path):
    """Retired legacy runner. No Codex CLI or subscription execution is permitted."""
    raise ValueError(
        "Legacy Codex execution is disabled. Use the governed free-only GitHub Actions worker; "
        "model inference pauses until AI_ORG_PROVIDER_ELIGIBILITY proves provider-enforced zero-charge "
        "billing, terms and actual adapter qualification."
    )


def main():
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("demo")
    gate_args = commands.add_parser("gate")
    gate_args.add_argument("evidence", type=Path)
    report_args = commands.add_parser("report")
    report_args.add_argument("ledger", type=Path)
    daily_args = commands.add_parser("daily-report")
    daily_args.add_argument("status", type=Path)
    daily_args.add_argument("--ledger", type=Path, required=True)
    run_args = commands.add_parser("run")
    run_args.add_argument("team")
    run_args.add_argument("role")
    run_args.add_argument("brief", type=Path)
    run_args.add_argument("--ledger", type=Path, required=True)
    args = parser.parse_args()
    if args.command == "report":
        print(json.dumps(report(args.ledger), indent=2))
    elif args.command == "daily-report":
        print(daily_report(args.status, args.ledger), end="")
    elif args.command == "gate":
        try:
            verdict = gate(**json.loads(args.evidence.read_text()))
        except (ValueError, TypeError, OSError) as exc:
            parser.exit(2, str(exc) + "\n")
        print(verdict)
        return 1 if verdict.startswith("blocked") else 0
    elif args.command == "demo":
        evidence = dict(commit="synthetic", qa_commit="synthetic", ci_commit="synthetic",
                        qa_pass=True, ci_pass=True, conflict=True)
        print(gate(**evidence, decisions={"Ankit": "A", "Manu": "B"}))
        print(gate(**evidence, decisions={"Ankit": "A", "Manu": "A"}))
    else:
        try:
            return run(args.team, args.role, args.brief, args.ledger)
        except (ValueError, OSError) as exc:
            parser.exit(1, str(exc) + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
