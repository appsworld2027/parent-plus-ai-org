import importlib.util
from pathlib import Path
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from http.server import ThreadingHTTPServer
from threading import Thread
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
APP_DIR = ROOT / "fixtures" / "reminder-board"
import sys
sys.path.insert(0, str(APP_DIR))
from app import BoardHandler, BoardStore, DEMO_USERS  # noqa: E402


DUE = "2026-12-02T10:00:00Z"
FUTURE = "2026-12-10T10:00:00Z"
NOW = "2026-12-03T10:00:00Z"


class ReminderBoardTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.db = str(Path(self.tmp.name) / "board.sqlite")
        self.board = BoardStore(self.db)

    def payload(self, key, title="Synthetic reminder", due_at=DUE):
        return {"title": title, "dueAt": due_at, "idempotencyKey": key}

    def test_create_retry_is_idempotent_and_payload_reuse_conflicts(self):
        status, first = self.board.create("alice", self.payload("create-1"), now=NOW)
        retry_status, retry = self.board.create("alice", self.payload("create-1"), now=NOW)
        conflict_status, conflict = self.board.create("alice", self.payload("create-1", "Different"), now=NOW)
        self.assertEqual(status, 201)
        self.assertEqual(retry_status, 200)
        self.assertEqual(first["record"]["id"], retry["record"]["id"])
        self.assertEqual(conflict_status, 409)
        self.assertEqual(conflict["code"], "idempotency_conflict")
        self.assertEqual(len(self.board.list("alice", now=NOW)["records"]), 1)

    def test_tenant_is_derived_from_server_user_and_same_ids_are_isolated(self):
        a_status, a = self.board.create("alice", self.payload("same-key", "Tenant A"))
        b_status, b = self.board.create("bob", self.payload("same-key", "Tenant B"))
        self.assertEqual((a_status, b_status), (201, 201))
        self.assertNotEqual(a["record"]["id"], b["record"]["id"])
        self.assertEqual([r["title"] for r in self.board.list("alice")["records"]], ["Tenant A"])
        self.assertEqual([r["title"] for r in self.board.list("bob")["records"]], ["Tenant B"])
        self.assertEqual(self.board.get("alice", b["record"]["id"])[0], 404)

    def test_stale_edit_is_rejected_without_overwriting_newer_value(self):
        _, created = self.board.create("alice", self.payload("create-2"))
        rid = created["record"]["id"]
        status, updated = self.board.update("alice", rid, {
            "title": "New title", "dueAt": FUTURE, "completed": False,
            "expectedVersion": 1, "idempotencyKey": "edit-1",
        })
        stale_status, stale = self.board.update("alice", rid, {
            "title": "Stale overwrite", "dueAt": DUE, "completed": False,
            "expectedVersion": 1, "idempotencyKey": "edit-2",
        })
        self.assertEqual(status, 200)
        self.assertEqual(updated["record"]["version"], 2)
        self.assertEqual(stale_status, 409)
        self.assertEqual(stale["code"], "stale")
        self.assertEqual(self.board.get("alice", rid)[1]["record"]["title"], "New title")

    def test_due_and_completed_filters_use_server_time_and_state(self):
        _, due = self.board.create("alice", self.payload("due-1", "Due now", DUE))
        _, future = self.board.create("alice", self.payload("future-1", "Future", FUTURE))
        due_rows = self.board.list("alice", filter_name="due", now=NOW)["records"]
        self.assertEqual([r["id"] for r in due_rows], [due["record"]["id"]])
        status, completed = self.board.complete("alice", due["record"]["id"], {
            "expectedVersion": 1, "idempotencyKey": "complete-1",
        }, now=NOW)
        self.assertEqual(status, 200)
        self.assertTrue(completed["record"]["completed"])
        self.assertEqual([r["id"] for r in self.board.list("alice", filter_name="completed", now=NOW)["records"]],
                         [due["record"]["id"]])
        self.assertEqual([r["id"] for r in self.board.list("alice", filter_name="due", now=NOW)["records"]], [])

    def test_completion_replay_returns_original_receipt_after_later_edit(self):
        _, created = self.board.create("alice", self.payload("create-before-complete"), now=NOW)
        rid = created["record"]["id"]
        request = {"expectedVersion": 1, "idempotencyKey": "complete-replay"}
        first = self.board.complete("alice", rid, request, now=NOW)
        self.assertEqual(first[0], 200)
        status, later = self.board.update("alice", rid, {
            "title": "Edited after completion", "dueAt": FUTURE, "completed": True,
            "expectedVersion": 2, "idempotencyKey": "later-edit",
        }, now=NOW)
        self.assertEqual(status, 200)
        self.assertEqual(self.board.complete("alice", rid, request, now=NOW), first)
        changed = self.board.complete("alice", rid, {**request, "expectedVersion": 3}, now=NOW)
        self.assertEqual(changed[0], 409)
        self.assertEqual(changed[1]["code"], "idempotency_conflict")
        self.assertEqual(self.board.get("alice", rid), (200, later))

    def test_viewer_cannot_create_edit_or_dispatch(self):
        self.assertEqual(self.board.create("viewer-a", self.payload("viewer-1"))[0], 403)
        self.assertEqual(self.board.dispatch_notifications("viewer-a", mode="success")[0], 403)

    def test_invalid_title_and_timezone_are_rejected_without_writes(self):
        self.assertEqual(self.board.create("alice", self.payload("bad-1", "  "))[0], 400)
        self.assertEqual(self.board.create("alice", self.payload("bad-2", "Valid", "2026-12-02T10:00:00"))[0], 400)
        self.assertEqual(self.board.list("alice")["records"], [])

    def test_notification_429_preserves_retry_after_without_delivery(self):
        _, created = self.board.create("alice", self.payload("notify-429"), now=NOW)
        status, result = self.board.dispatch_notifications("alice", mode="rate_limit", now=NOW)
        self.assertEqual(status, 200)
        self.assertEqual(result["state"], "paused")
        self.assertEqual(result["retryAfterSeconds"], 8)
        self.assertEqual(result["delivered"], 0)
        self.assertEqual(self.board.notification_delivery_count(), 0)

    def test_timeout_after_effect_retries_same_key_without_duplicate_delivery(self):
        _, created = self.board.create("alice", self.payload("notify-timeout"), now=NOW)
        first_status, first = self.board.dispatch_notifications("alice", mode="timeout_after", now=NOW)
        second_status, second = self.board.dispatch_notifications("alice", mode="success", now=NOW)
        self.assertEqual(first_status, 200)
        self.assertEqual(first["state"], "unknown")
        self.assertEqual(second_status, 200)
        self.assertEqual(second["state"], "sent")
        self.assertEqual(self.board.notification_delivery_count(), 1)

    def test_malformed_success_response_never_marks_notification_sent(self):
        _, created = self.board.create("alice", self.payload("notify-malformed"), now=NOW)
        status, result = self.board.dispatch_notifications("alice", mode="malformed", now=NOW)
        self.assertEqual(status, 200)
        self.assertEqual(result["state"], "failed")
        self.assertEqual(self.board.notification_delivery_count(), 0)

    def test_stale_idempotent_replay_preserves_conflict_status(self):
        _, created = self.board.create("alice", self.payload("replay-create"), now=NOW)
        rid = created["record"]["id"]
        self.board.update("alice", rid, {
            "title": "Current title", "dueAt": FUTURE, "completed": False,
            "expectedVersion": 1, "idempotencyKey": "first-edit",
        }, now=NOW)
        stale_payload = {
            "title": "Stale title", "dueAt": DUE, "completed": False,
            "expectedVersion": 1, "idempotencyKey": "stale-replay",
        }
        first_status, first = self.board.update("alice", rid, stale_payload, now=NOW)
        retry_status, retry = self.board.update("alice", rid, stale_payload, now=NOW)
        self.assertEqual(first_status, 409)
        self.assertEqual(retry_status, 409)
        self.assertEqual(retry["code"], "stale")
        self.assertEqual(self.board.get("alice", rid)[1]["record"]["title"], "Current title")

    def test_notification_retry_budget_is_bounded(self):
        self.board.create("alice", self.payload("retry-budget"), now=NOW)
        results = [self.board.dispatch_notifications("alice", mode="timeout_before", now=NOW) for _ in range(4)]
        self.assertEqual([result[1]["state"] for result in results], ["unknown", "unknown", "unknown", "failed"])
        self.assertEqual(results[-1][1]["attempts"], 3)
        self.assertEqual(self.board.notification_delivery_count(), 0)

    def test_duplicate_notification_provider_effect_is_idempotent(self):
        self.board.create("alice", self.payload("notify-duplicate"), now=NOW)
        status, result = self.board.dispatch_notifications("alice", mode="duplicate", now=NOW)
        self.assertEqual(status, 200)
        self.assertEqual(result["state"], "sent")
        self.assertEqual(self.board.notification_delivery_count(), 1)

    def test_legacy_schema_migration_preserves_existing_rows(self):
        import sqlite3
        legacy_db = str(Path(self.tmp.name) / "legacy.sqlite")
        conn = sqlite3.connect(legacy_db)
        conn.execute("CREATE TABLE reminders (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, title TEXT NOT NULL)")
        conn.execute("INSERT INTO reminders VALUES ('legacy-1','tenant-a','Legacy reminder')")
        conn.commit()
        conn.close()
        migrated = BoardStore(legacy_db)
        record = migrated.get("alice", "legacy-1")[1]["record"]
        self.assertEqual(record["title"], "Legacy reminder")
        self.assertEqual(record["version"], 1)
        self.assertFalse(record["completed"])
        self.assertTrue(record["dueAt"])

    def test_concurrent_same_request_creates_exactly_one_reminder(self):
        payload = self.payload("parallel-create")
        with ThreadPoolExecutor(max_workers=8) as pool:
            results = list(pool.map(lambda _: self.board.create("alice", payload), range(8)))
        self.assertEqual(sum(status == 201 for status, _ in results), 1)
        self.assertEqual(sum(status == 200 for status, _ in results), 7)
        self.assertEqual(len(self.board.list("alice")["records"]), 1)

    def test_http_journey_health_session_create_list_complete_and_tenant_denial(self):
        BoardHandler.store = self.board
        server = ThreadingHTTPServer(("127.0.0.1", 0), BoardHandler)
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        base = "http://127.0.0.1:" + str(server.server_port)

        def request(path, user=None, method="GET", body=None):
            headers = {}
            if user:
                headers["X-Demo-User"] = user
            data = None
            if body is not None:
                headers["Content-Type"] = "application/json"
                data = __import__("json").dumps(body).encode()
            req = Request(base + path, data=data, headers=headers, method=method)
            with urlopen(req, timeout=3) as response:
                return response.status, __import__("json").loads(response.read())

        self.assertEqual(request("/healthz")[1]["mode"], "synthetic-only")
        self.assertEqual(request("/api/session", "alice")[1]["tenant"], "tenant-a")
        status, created = request("/api/reminders", "alice", "POST", self.payload("http-create"))
        self.assertEqual(status, 201)
        rid = created["record"]["id"]
        self.assertEqual(len(request("/api/reminders", "alice")[1]["records"]), 1)
        status, completed = request("/api/reminders/" + rid + "/complete", "alice", "POST",
                                    {"expectedVersion": 1, "idempotencyKey": "http-complete"})
        self.assertEqual(status, 200)
        self.assertTrue(completed["record"]["completed"])
        self.assertEqual(request("/api/reminders", "bob")[1]["records"], [])

    def test_restart_recovers_unknown_effect_and_idempotent_create(self):
        payload = self.payload("restart-create")
        status, created = self.board.create("alice", payload, now=NOW)
        self.assertEqual(status, 201)
        self.assertEqual(self.board.dispatch_notifications("alice", mode="timeout_after", now=NOW)[1]["state"], "unknown")
        recovered = BoardStore(self.db)
        status, replay = recovered.create("alice", payload, now=NOW)
        self.assertEqual((status, replay), (200, created))
        self.assertEqual(recovered.dispatch_notifications("alice", mode="success", now=NOW)[1]["state"], "sent")
        self.assertEqual(recovered.notification_delivery_count(), 1)
        self.assertEqual(recovered.list("bob")["records"], [])
        self.assertEqual(recovered.dispatch_notifications("alice", mode="success", now=NOW)[1]["state"], "idle")

    def test_restart_honors_persisted_retry_after(self):
        self.board.create("alice", self.payload("restart-429"), now=NOW)
        self.assertEqual(self.board.dispatch_notifications("alice", mode="rate_limit", now=NOW)[1]["state"], "paused")
        recovered = BoardStore(self.db)
        self.assertEqual(recovered.dispatch_notifications("alice", mode="success", now="2026-12-03T10:00:07Z")[1]["state"], "idle")
        self.assertEqual(recovered.notification_delivery_count(), 0)
        self.assertEqual(recovered.dispatch_notifications("alice", mode="success", now="2026-12-03T10:00:08Z")[1]["state"], "sent")
        self.assertEqual(recovered.notification_delivery_count(), 1)

    def test_founder_ui_exposes_accessible_states_and_offline_retry(self):
        html = (APP_DIR / "index.html").read_text(encoding="utf-8")
        for text in ("role=\"status\"", "role=\"alert\"", "aria-live", "Retry sync",
                     "Offline", "Permission denied", "Pending", "Completed", "Due"):
            self.assertIn(text, html)
        self.assertIn("localStorage", html)
        self.assertIn("idempotencyKey", html)
        self.assertIn('localStorage.getItem("reminder-board-cache:"+state.user)', html)
        self.assertIn('localStorage.getItem("reminder-board-queue:"+state.user)', html)
        self.assertNotIn('localStorage.getItem("reminder-board-cache")', html)
        self.assertNotIn("https://", html)


if __name__ == "__main__":
    unittest.main()
