"""Store completed reports in a local SQLite database."""
import json
import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from uuid import uuid4


class SessionStore:
    def __init__(self, path):
        self.path = path

    def connect(self):
        db = sqlite3.connect(self.path)
        try:
            db.execute("""CREATE TABLE IF NOT EXISTS sessions (
                id TEXT PRIMARY KEY, created_at TEXT NOT NULL,
                idea TEXT NOT NULL, mode TEXT NOT NULL, score INTEGER NOT NULL,
                max_score INTEGER NOT NULL, report TEXT NOT NULL
            )""")
        except sqlite3.Error:
            db.close()
            raise
        return db

    def save(self, session_id, report):
        session_id = session_id or uuid4().hex
        with closing(self.connect()) as db, db:
            db.execute("""INSERT INTO sessions VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET idea=excluded.idea, mode=excluded.mode,
                score=excluded.score, max_score=excluded.max_score, report=excluded.report""",
                (session_id, datetime.now(timezone.utc).isoformat(), report["idea"],
                 report["mode"], report["score"], report["max_score"],
                 json.dumps(report, ensure_ascii=False)))
        return session_id

    def recent(self):
        with closing(self.connect()) as db:
            db.row_factory = sqlite3.Row
            return [dict(row) for row in db.execute("""SELECT id, created_at, idea, mode,
                score, max_score, json_extract(report, '$.kind') AS kind FROM sessions ORDER BY created_at DESC LIMIT 100""")]

    def read(self, session_id):
        with closing(self.connect()) as db:
            row = db.execute("SELECT report FROM sessions WHERE id = ?", (session_id,)).fetchone()
        return json.loads(row[0]) if row else None
