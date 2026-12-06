# Synthetic Reminder Board

A fictional, local-only multi-tenant product fixture for AI Org Workstream C and issue #129.

Run with: python3 app.py
Open: http://127.0.0.1:8765

Demo users: alice (tenant A owner), viewer-a (tenant A read-only), bob (tenant B owner). Tenant identity is derived from a server-side demo-user map; clients cannot choose a tenant ID.

Set REMINDER_BOARD_DB to a disposable SQLite file and PORT to change the database or port. The server binds only to loopback.

Verify with: python3 -m unittest discover -s ../../tests -p 'test_reminder_board.py' -v

All identities, reminders and notifications are synthetic. The mock provider never contacts a network service. No production credentials, external provider, paid inference or customer data are used. localStorage is an offline queue/cache, not proof of server persistence. Queued writes remain pending until acknowledged. Idempotency keys are tenant-scoped; optimistic concurrency rejects stale writes. This fixture is a test target/reference implementation, not evidence that AI Org autonomously built or qualified it.
