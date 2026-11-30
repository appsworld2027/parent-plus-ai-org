import json
from pathlib import Path
import sqlite3
import tempfile
import unittest

from demo.reminders import deliver, prepare
from org import ROOT, daily_report, gate, run


class OrganizationTests(unittest.TestCase):
    def setUp(self):
        self.evidence = dict(commit="a", qa_commit="a", ci_commit="a", qa_pass=True,
                             ci_pass=True, conflict=True)

    def test_governance(self):
        decisions = {"Ankit": "A", "Manu": "A"}
        for pending in ({}, {"Ankit": "A"}, {"Ankit": "A", "Manu": "B"}):
            self.assertIn("refer to Ankit and Manu", gate(**self.evidence, decisions=pending))
        self.assertEqual(gate(**self.evidence, decisions=decisions), "ready for human merge")
        for override in ({"qa_pass": False}, {"ci_pass": False}, {"ci_commit": "old"},
                         {"qa_commit": "old"}):
            self.assertTrue(gate(**(self.evidence | override), decisions=decisions).startswith("blocked"))

    def test_synthetic_duplicate_delivery(self):
        with sqlite3.connect(":memory:") as db:
            prepare(db)
            deliver(db, "demo-1", "Reminder")
            deliver(db, "demo-1", "Reminder")
            self.assertEqual(db.execute("SELECT * FROM reminder").fetchall(),
                             [("demo-1", "Reminder")])

    def test_legacy_codex_runner_is_disabled_without_side_effects(self):
        with tempfile.TemporaryDirectory() as directory:
            ledger = Path(directory) / "usage.jsonl"
            brief = ROOT / "demo" / "brief.md"
            with self.assertRaisesRegex(ValueError, "Legacy Codex execution is disabled"):
                run("A", "qa", brief, ledger)
            self.assertFalse(ledger.exists())

    def test_legacy_codex_execution_path_is_absent(self):
        source = (ROOT / "org.py").read_text()
        self.assertNotIn("subprocess.run", source)
        self.assertNotIn("codex exec", source)
        self.assertNotIn(".codex/agents", source)
        self.assertIn("Legacy Codex execution is disabled", source)

    def test_daily_report_is_truthful_about_missing_usage(self):
        output = daily_report(ROOT / "demo" / "status.json", ROOT / "demo" / "usage.jsonl")
        self.assertIn("Attempts: 1", output)
        self.assertIn("Attempts missing token measurements: 1", output)
        self.assertIn("Incremental spend: 0", output)
