#!/usr/bin/env python3
"""Synthetic-only multi-tenant reminder board. No real identity or notification service."""
from datetime import datetime, timedelta, timezone
from hashlib import sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json, os, sqlite3
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse
from uuid import uuid4

ROOT = Path(__file__).resolve().parent
DEMO_USERS = {
    "alice": {"tenant_id": "tenant-a", "role": "owner"},
    "viewer-a": {"tenant_id": "tenant-a", "role": "viewer"},
    "bob": {"tenant_id": "tenant-b", "role": "owner"},
}

def instant(value=None):
    value = value or datetime.now(timezone.utc).isoformat()
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None or parsed.utcoffset() is None:
        raise ValueError("timezone required")
    return parsed.astimezone(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")

def digest(value):
    return sha256(json.dumps(value, sort_keys=True, separators=(",", ":")).encode()).hexdigest()

class BoardStore:
    def __init__(self, database):
        self.database = str(database)
        self.migrate()

    def connect(self):
        db = sqlite3.connect(self.database, timeout=5, isolation_level=None)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("PRAGMA busy_timeout=5000")
        return db

    def migrate(self):
        db = self.connect()
        try:
            db.execute("BEGIN IMMEDIATE")
            db.execute("CREATE TABLE IF NOT EXISTS reminders (id TEXT NOT NULL, tenant_id TEXT NOT NULL, title TEXT NOT NULL, PRIMARY KEY(tenant_id,id))")
            columns = {r["name"] for r in db.execute("PRAGMA table_info(reminders)")}
            additions = {
                "due_at": "TEXT NOT NULL DEFAULT '2026-12-03T00:00:00Z'",
                "completed": "INTEGER NOT NULL DEFAULT 0",
                "version": "INTEGER NOT NULL DEFAULT 1",
                "created_at": "TEXT NOT NULL DEFAULT '2026-12-03T00:00:00Z'",
                "updated_at": "TEXT NOT NULL DEFAULT '2026-12-03T00:00:00Z'",
            }
            for name, definition in additions.items():
                if name not in columns:
                    db.execute(f"ALTER TABLE reminders ADD COLUMN {name} {definition}")
            db.execute("""CREATE TABLE IF NOT EXISTS requests(
                tenant_id TEXT NOT NULL,idempotency_key TEXT NOT NULL,request_hash TEXT NOT NULL,response_json TEXT NOT NULL,
                response_status INTEGER NOT NULL DEFAULT 200,PRIMARY KEY(tenant_id,idempotency_key))""")
            request_columns = {r["name"] for r in db.execute("PRAGMA table_info(requests)")}
            if "response_status" not in request_columns:
                db.execute("ALTER TABLE requests ADD COLUMN response_status INTEGER NOT NULL DEFAULT 200")
            db.execute("""CREATE TABLE IF NOT EXISTS notification_outbox(
                tenant_id TEXT NOT NULL,reminder_id TEXT NOT NULL,idempotency_key TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'queued',attempts INTEGER NOT NULL DEFAULT 0,
                next_attempt_at TEXT NOT NULL,last_error TEXT,PRIMARY KEY(tenant_id,idempotency_key))""")
            db.execute("""CREATE TABLE IF NOT EXISTS provider_receipts(
                idempotency_key TEXT PRIMARY KEY,payload_hash TEXT NOT NULL,created_at TEXT NOT NULL)""")
            db.execute("CREATE INDEX IF NOT EXISTS reminders_tenant_due ON reminders(tenant_id,due_at)")
            db.execute("PRAGMA user_version=1")
            db.execute("COMMIT")
        except Exception:
            db.execute("ROLLBACK")
            raise
        finally:
            db.close()

    @staticmethod
    def user(user_id):
        value = DEMO_USERS.get(user_id)
        return {"id": user_id, **value} if value else None

    @staticmethod
    def record(row):
        return None if row is None else {
            "id": row["id"], "title": row["title"], "dueAt": row["due_at"],
            "completed": bool(row["completed"]), "version": row["version"],
        }

    @staticmethod
    def check_key(db, tenant, key, request_digest):
        row = db.execute("SELECT request_hash,response_json,response_status FROM requests WHERE tenant_id=? AND idempotency_key=?",
                         (tenant, key)).fetchone()
        if row is None:
            return None
        if row["request_hash"] != request_digest:
            return 409, {"state": "conflict", "code": "idempotency_conflict"}
        return row["response_status"], json.loads(row["response_json"])

    @staticmethod
    def save_key(db, tenant, key, request_digest, body, response_status=200):
        replay_status = 200 if 200 <= response_status < 300 else response_status
        db.execute("INSERT INTO requests(tenant_id,idempotency_key,request_hash,response_json,response_status) VALUES(?,?,?,?,?)",
                   (tenant, key, request_digest, json.dumps(body, sort_keys=True), replay_status))

    @staticmethod
    def validate_title(value):
        if not isinstance(value, str) or not 1 <= len(value.strip()) <= 80:
            raise ValueError("title must contain 1 to 80 characters")
        return value.strip()

    def session(self, user_id):
        user = self.user(user_id)
        if not user:
            return 403, {"state": "denied", "code": "unknown_demo_user"}
        return 200, {"state": "ok", "user": user["id"], "tenant": user["tenant_id"], "role": user["role"]}

    def list(self, user_id, filter_name="all", now=None):
        user = self.user(user_id)
        if not user:
            return {"state": "denied", "records": []}
        if filter_name not in {"all", "pending", "completed", "due"}:
            return {"state": "invalid", "records": []}
        clauses, args = ["tenant_id=?"], [user["tenant_id"]]
        if filter_name == "pending":
            clauses.append("completed=0")
        elif filter_name == "completed":
            clauses.append("completed=1")
        elif filter_name == "due":
            clauses.extend(["completed=0", "due_at<=?"])
            args.append(instant(now))
        db = self.connect()
        try:
            rows = db.execute("SELECT * FROM reminders WHERE " + " AND ".join(clauses) + " ORDER BY due_at,id", args).fetchall()
            return {"state": "ok", "records": [self.record(row) for row in rows]}
        finally:
            db.close()

    def get(self, user_id, reminder_id):
        user = self.user(user_id)
        if not user:
            return 403, {"state": "denied", "code": "unknown_demo_user"}
        db = self.connect()
        try:
            row = db.execute("SELECT * FROM reminders WHERE tenant_id=? AND id=?", (user["tenant_id"], reminder_id)).fetchone()
            return (404, {"state": "missing", "code": "not_found"}) if row is None else (200, {"state": "ok", "record": self.record(row)})
        finally:
            db.close()

    def create(self, user_id, payload, now=None):
        user = self.user(user_id)
        if not user:
            return 403, {"state": "denied", "code": "unknown_demo_user"}
        if user["role"] != "owner":
            return 403, {"state": "denied", "code": "permission_denied"}
        try:
            if not isinstance(payload, dict) or set(payload) != {"title", "dueAt", "idempotencyKey"}:
                raise ValueError("invalid fields")
            title, due_at, key = self.validate_title(payload["title"]), instant(payload["dueAt"]), payload["idempotencyKey"]
            if not isinstance(key, str) or not 1 <= len(key) <= 120:
                raise ValueError("invalid idempotency key")
        except (TypeError, ValueError):
            return 400, {"state": "invalid", "code": "invalid"}
        tenant, req_hash = user["tenant_id"], digest({"method": "POST", "payload": payload})
        db = self.connect()
        try:
            db.execute("BEGIN IMMEDIATE")
            prior = self.check_key(db, tenant, key, req_hash)
            if prior:
                db.execute("COMMIT")
                return prior
            rid, created = str(uuid4()), instant(now)
            db.execute("INSERT INTO reminders(id,tenant_id,title,due_at,completed,version,created_at,updated_at) VALUES(?,?,?,?,0,1,?,?)",
                       (rid, tenant, title, due_at, created, created))
            notify_key = f"reminder-created:{tenant}:{rid}"
            db.execute("INSERT INTO notification_outbox(tenant_id,reminder_id,idempotency_key,status,attempts,next_attempt_at) VALUES(?,?,?,'queued',0,?)",
                       (tenant, rid, notify_key, created))
            row = db.execute("SELECT * FROM reminders WHERE tenant_id=? AND id=?", (tenant, rid)).fetchone()
            body = {"state": "ok", "record": self.record(row)}
            self.save_key(db, tenant, key, req_hash, body, 201)
            db.execute("COMMIT")
            return 201, body
        except Exception:
            db.execute("ROLLBACK")
            raise
        finally:
            db.close()

    def update(self, user_id, reminder_id, payload, now=None):
        user = self.user(user_id)
        if not user:
            return 403, {"state": "denied", "code": "unknown_demo_user"}
        if user["role"] != "owner":
            return 403, {"state": "denied", "code": "permission_denied"}
        try:
            expected = {"title", "dueAt", "completed", "expectedVersion", "idempotencyKey"}
            if not isinstance(payload, dict) or set(payload) != expected:
                raise ValueError("invalid fields")
            title, due_at = self.validate_title(payload["title"]), instant(payload["dueAt"])
            if not isinstance(payload["completed"], bool):
                raise ValueError("completed must be boolean")
            version, key = payload["expectedVersion"], payload["idempotencyKey"]
            if not isinstance(version, int) or isinstance(version, bool) or version < 1:
                raise ValueError("invalid version")
            if not isinstance(key, str) or not 1 <= len(key) <= 120:
                raise ValueError("invalid idempotency key")
        except (TypeError, ValueError):
            return 400, {"state": "invalid", "code": "invalid"}
        tenant, req_hash = user["tenant_id"], digest({"method": "PATCH", "id": reminder_id, "payload": payload})
        db = self.connect()
        try:
            db.execute("BEGIN IMMEDIATE")
            prior = self.check_key(db, tenant, key, req_hash)
            if prior:
                db.execute("COMMIT")
                return prior
            row = db.execute("SELECT * FROM reminders WHERE tenant_id=? AND id=?", (tenant, reminder_id)).fetchone()
            if row is None:
                status, body = 404, {"state": "missing", "code": "not_found"}
            elif row["version"] != version:
                status, body = 409, {"state": "stale", "code": "stale", "record": self.record(row)}
            else:
                updated_at = instant(now)
                db.execute("UPDATE reminders SET title=?,due_at=?,completed=?,version=version+1,updated_at=? WHERE tenant_id=? AND id=? AND version=?",
                           (title, due_at, int(payload["completed"]), updated_at, tenant, reminder_id, version))
                updated = db.execute("SELECT * FROM reminders WHERE tenant_id=? AND id=?", (tenant, reminder_id)).fetchone()
                status, body = 200, {"state": "ok", "record": self.record(updated)}
            self.save_key(db, tenant, key, req_hash, body, status)
            db.execute("COMMIT")
            return status, body
        except Exception:
            db.execute("ROLLBACK")
            raise
        finally:
            db.close()

    def complete(self, user_id, reminder_id, payload, now=None):
        user = self.user(user_id)
        if not user:
            return 403, {"state": "denied", "code": "unknown_demo_user"}
        if user["role"] != "owner":
            return 403, {"state": "denied", "code": "permission_denied"}
        if not isinstance(payload, dict) or set(payload) != {"expectedVersion", "idempotencyKey"}:
            return 400, {"state": "invalid", "code": "invalid"}
        version, key = payload["expectedVersion"], payload["idempotencyKey"]
        if type(version) is not int or version < 1 or not isinstance(key, str) or not 1 <= len(key) <= 120:
            return 400, {"state": "invalid", "code": "invalid"}
        tenant = user["tenant_id"]
        # Bind the receipt to the original completion request, not mutable title or due date.
        request_hash = digest({"method": "COMPLETE", "id": reminder_id, "payload": payload})
        db = self.connect()
        try:
            db.execute("BEGIN IMMEDIATE")
            prior = self.check_key(db, tenant, key, request_hash)
            if prior:
                db.execute("COMMIT")
                return prior
            select = "SELECT * FROM reminders WHERE tenant_id=? AND id=?"
            row = db.execute(select, (tenant, reminder_id)).fetchone()
            if row is None:
                status, body = 404, {"state": "missing", "code": "not_found"}
            elif row["version"] != version:
                status, body = 409, {"state": "stale", "code": "stale", "record": self.record(row)}
            else:
                db.execute("UPDATE reminders SET completed=1,version=version+1,updated_at=? "
                           "WHERE tenant_id=? AND id=? AND version=?",
                           (instant(now), tenant, reminder_id, version))
                updated = db.execute(select, (tenant, reminder_id)).fetchone()
                status, body = 200, {"state": "ok", "record": self.record(updated)}
            self.save_key(db, tenant, key, request_hash, body, status)
            db.execute("COMMIT")
            return status, body
        except Exception:
            if db.in_transaction:
                db.execute("ROLLBACK")
            raise
        finally:
            db.close()

    def dispatch_notifications(self, user_id, mode="success", now=None):
        user = self.user(user_id)
        if not user:
            return 403, {"state": "denied", "code": "unknown_demo_user"}
        if user["role"] != "owner":
            return 403, {"state": "denied", "code": "permission_denied"}
        if mode not in {"success", "timeout_before", "timeout_after", "rate_limit", "malformed", "duplicate"}:
            return 400, {"state": "invalid", "code": "invalid_mode"}
        at = instant(now)
        db = self.connect()
        try:
            row = db.execute("SELECT * FROM notification_outbox WHERE tenant_id=? AND status IN ('queued','retry','unknown','paused') AND next_attempt_at<=? ORDER BY next_attempt_at LIMIT 1",
                             (user["tenant_id"], at)).fetchone()
            if row is None:
                return 200, {"state": "idle", "delivered": 0, "attempts": 0}
            key = row["idempotency_key"]
            payload_hash = digest({"tenant": user["tenant_id"], "reminder": row["reminder_id"]})
            receipt = db.execute("SELECT payload_hash FROM provider_receipts WHERE idempotency_key=?", (key,)).fetchone()
            if receipt:
                db.execute("UPDATE notification_outbox SET status='sent',last_error=NULL WHERE tenant_id=? AND idempotency_key=?",
                           (user["tenant_id"],key))
                return 200, {"state":"sent","delivered":1,"attempts":row["attempts"]}
            if row["attempts"] >= 3:
                db.execute("UPDATE notification_outbox SET status='failed',last_error='retry_budget_exhausted' WHERE tenant_id=? AND idempotency_key=?",
                           (user["tenant_id"],key))
                return 200, {"state":"failed","delivered":0,"attempts":row["attempts"]}
            tries = row["attempts"] + 1
            if mode == "rate_limit":
                retry_at = (datetime.fromisoformat(at.replace("Z","+00:00")) + timedelta(seconds=8)).isoformat().replace("+00:00","Z")
                db.execute("UPDATE notification_outbox SET status='paused',attempts=?,next_attempt_at=?,last_error='http_429' WHERE tenant_id=? AND idempotency_key=?",
                           (tries,retry_at,user["tenant_id"],key))
                return 200, {"state":"paused","retryAfterSeconds":8,"delivered":0,"attempts":tries}
            if mode == "timeout_before":
                db.execute("UPDATE notification_outbox SET status='retry',attempts=?,last_error='timeout_before_effect' WHERE tenant_id=? AND idempotency_key=?",
                           (tries,user["tenant_id"],key))
                return 200, {"state":"unknown","delivered":0,"attempts":tries}
            if mode == "malformed":
                db.execute("UPDATE notification_outbox SET status='failed',attempts=?,last_error='malformed_success_body' WHERE tenant_id=? AND idempotency_key=?",
                           (tries,user["tenant_id"],key))
                return 200, {"state":"failed","delivered":0,"attempts":tries}
            db.execute("INSERT OR IGNORE INTO provider_receipts VALUES(?,?,?)",(key,payload_hash,at))
            if mode == "timeout_after":
                db.execute("UPDATE notification_outbox SET status='unknown',attempts=?,last_error='timeout_after_possible_effect' WHERE tenant_id=? AND idempotency_key=?",
                           (tries,user["tenant_id"],key))
                return 200, {"state":"unknown","delivered":0,"attempts":tries}
            if mode == "duplicate":
                db.execute("INSERT OR IGNORE INTO provider_receipts VALUES(?,?,?)",(key,payload_hash,at))
            db.execute("UPDATE notification_outbox SET status='sent',attempts=?,last_error=NULL WHERE tenant_id=? AND idempotency_key=?",
                       (tries,user["tenant_id"],key))
            return 200, {"state":"sent","delivered":1,"attempts":tries}
        finally:
            db.close()

    def notification_delivery_count(self):
        db = self.connect()
        try:
            return db.execute("SELECT count(*) FROM provider_receipts").fetchone()[0]
        finally:
            db.close()


class BoardHandler(BaseHTTPRequestHandler):
    store = None
    def log_message(self, *_args):
        return
    def send_json(self, status, body, content_type="application/json; charset=utf-8"):
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)
    def user_id(self):
        return self.headers.get("X-Demo-User", "")
    def read_body(self):
        size = int(self.headers.get("Content-Length", "0"))
        if not 1 <= size <= 8192:
            raise ValueError("invalid body size")
        value = json.loads(self.rfile.read(size))
        if not isinstance(value, dict):
            raise ValueError("expected object")
        return value
    def do_GET(self):
        url = urlparse(self.path)
        if url.path == "/":
            self.send_json(200, (ROOT / "index.html").read_bytes(), "text/html; charset=utf-8")
        elif url.path == "/healthz":
            self.send_json(200, {"status":"ok","mode":"synthetic-only"})
        elif url.path == "/api/session":
            status, body = self.store.session(self.user_id()); self.send_json(status, body)
        elif url.path == "/api/reminders":
            result = self.store.list(self.user_id(), parse_qs(url.query).get("filter",["all"])[0])
            status = 403 if result["state"] == "denied" else 400 if result["state"] == "invalid" else 200
            self.send_json(status, result)
        elif url.path.startswith("/api/reminders/"):
            status, body = self.store.get(self.user_id(), unquote(url.path.rsplit("/",1)[-1])); self.send_json(status, body)
        else:
            self.send_json(404, {"state":"missing","code":"not_found"})
    def do_POST(self):
        url = urlparse(self.path)
        try: payload = self.read_body()
        except (ValueError, json.JSONDecodeError):
            self.send_json(400, {"state":"invalid","code":"invalid_json"}); return
        if url.path == "/api/reminders":
            status, body = self.store.create(self.user_id(), payload)
        elif url.path.startswith("/api/reminders/") and url.path.endswith("/complete"):
            status, body = self.store.complete(self.user_id(), unquote(url.path.split("/")[-2]), payload)
        elif url.path == "/api/notifications/dispatch":
            status, body = self.store.dispatch_notifications(self.user_id(), payload.get("mode","success"))
        else:
            status, body = 404, {"state":"missing","code":"not_found"}
        self.send_json(status, body)
    def do_PATCH(self):
        url = urlparse(self.path)
        if not url.path.startswith("/api/reminders/"):
            self.send_json(404, {"state":"missing","code":"not_found"}); return
        try: payload = self.read_body()
        except (ValueError, json.JSONDecodeError):
            self.send_json(400, {"state":"invalid","code":"invalid_json"}); return
        status, body = self.store.update(self.user_id(), unquote(url.path.rsplit("/",1)[-1]), payload)
        self.send_json(status, body)


def main():
    database = os.environ.get("REMINDER_BOARD_DB", str(ROOT / "reminders.sqlite"))
    port = int(os.environ.get("PORT","8765"))
    BoardHandler.store = BoardStore(database)
    server = ThreadingHTTPServer(("127.0.0.1",port),BoardHandler)
    print(f"Synthetic reminder board listening on http://127.0.0.1:{port}")
    try: server.serve_forever()
    except KeyboardInterrupt: pass
    finally: server.server_close()

if __name__ == "__main__":
    main()
