/**
 * SQLite data store (decision 17): three tables. PDF files are never stored —
 * only the extracted fields and rule results.
 */
import Database from "better-sqlite3";

export type Db = Database.Database;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS applications (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name     TEXT NOT NULL,
  address       TEXT NOT NULL,
  date_of_birth TEXT NOT NULL,
  status        TEXT NOT NULL,
  created_at    TEXT NOT NULL
);

-- One row per upload. A re-upload adds a row, so history is kept;
-- the latest row per slot (highest id) is the one that counts.
CREATE TABLE IF NOT EXISTS documents (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER NOT NULL REFERENCES applications(id),
  slot           TEXT NOT NULL CHECK (slot IN ('identity', 'address')),
  extracted_json TEXT,            -- NULL when AI extraction failed
  rule_result    TEXT NOT NULL CHECK (rule_result IN ('PASS', 'FIX_NEEDED', 'NEEDS_REVIEW')),
  reasons        TEXT NOT NULL,   -- JSON array of { rule, message }
  uploaded_at    TEXT NOT NULL
);

-- Audit trail of every human decision.
CREATE TABLE IF NOT EXISTS review_decisions (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER NOT NULL REFERENCES applications(id),
  reviewer_name  TEXT NOT NULL,
  decision       TEXT NOT NULL CHECK (decision IN ('APPROVE', 'REQUEST_NEW_DOCUMENT')),
  reason         TEXT NOT NULL,
  decided_at     TEXT NOT NULL
);

-- Indexes for the two frequent lookups (review queue, documents of an application).
CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(status);
CREATE INDEX IF NOT EXISTS idx_documents_application ON documents(application_id);
`;

/** Opens (or creates) the database and makes sure the tables exist. Use ":memory:" in tests. */
export function openDatabase(path: string): Db {
  const db = new Database(path);
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA);
  return db;
}
