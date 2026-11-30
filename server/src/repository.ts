/**
 * All SQL lives here. Every query uses `?` placeholders (parameterised),
 * never string-built SQL, so user input can't change the query (NT-18).
 */
import type {
  ApplicationStatus,
  ApplicationView,
  DocumentView,
  ExtractedFields,
  RuleReason,
  RuleResult,
  Slot,
} from "./contracts.js";
import type { Db } from "./db.js";

interface ApplicationRow {
  id: number;
  full_name: string;
  address: string;
  date_of_birth: string;
  status: ApplicationStatus;
  created_at: string;
}

interface DocumentRow {
  id: number;
  application_id: number;
  slot: Slot;
  extracted_json: string | null;
  rule_result: RuleResult;
  reasons: string;
  uploaded_at: string;
}

export function insertApplication(
  db: Db,
  a: { fullName: string; address: string; dateOfBirth: string; createdAt: string },
): number {
  const result = db
    .prepare(
      "INSERT INTO applications (full_name, address, date_of_birth, status, created_at) VALUES (?, ?, ?, 'AWAITING_DOCUMENTS', ?)",
    )
    .run(a.fullName, a.address, a.dateOfBirth, a.createdAt);
  return Number(result.lastInsertRowid);
}

export function getApplicationRow(db: Db, id: number): ApplicationRow | undefined {
  return db.prepare("SELECT * FROM applications WHERE id = ?").get(id) as ApplicationRow | undefined;
}

export function setStatus(db: Db, id: number, status: ApplicationStatus): void {
  db.prepare("UPDATE applications SET status = ? WHERE id = ?").run(status, id);
}

export function insertDocument(
  db: Db,
  d: {
    applicationId: number;
    slot: Slot;
    extracted: ExtractedFields | null;
    result: RuleResult;
    reasons: RuleReason[];
    uploadedAt: string;
  },
): void {
  db.prepare(
    "INSERT INTO documents (application_id, slot, extracted_json, rule_result, reasons, uploaded_at) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(
    d.applicationId,
    d.slot,
    d.extracted ? JSON.stringify(d.extracted) : null,
    d.result,
    JSON.stringify(d.reasons),
    d.uploadedAt,
  );
}

/** Latest document per slot (highest id wins; older uploads stay as history). */
export function latestDocuments(db: Db, applicationId: number): Partial<Record<Slot, DocumentView>> {
  const rows = db
    .prepare("SELECT * FROM documents WHERE application_id = ? ORDER BY id ASC")
    .all(applicationId) as DocumentRow[];
  const latest: Partial<Record<Slot, DocumentView>> = {};
  for (const r of rows) {
    // Later rows overwrite earlier ones, so each slot ends with its newest upload.
    latest[r.slot] = {
      id: r.id,
      slot: r.slot,
      result: r.rule_result,
      reasons: JSON.parse(r.reasons) as RuleReason[],
      extracted: r.extracted_json ? (JSON.parse(r.extracted_json) as ExtractedFields) : null,
      uploadedAt: r.uploaded_at,
    };
  }
  return latest;
}

export function getApplicationView(db: Db, id: number): ApplicationView | undefined {
  const row = getApplicationRow(db, id);
  if (!row) return undefined;
  return {
    id: row.id,
    fullName: row.full_name,
    address: row.address,
    dateOfBirth: row.date_of_birth,
    status: row.status,
    createdAt: row.created_at,
    documents: latestDocuments(db, row.id),
  };
}

export function listByStatus(db: Db, status: ApplicationStatus): ApplicationView[] {
  const ids = db
    .prepare("SELECT id FROM applications WHERE status = ? ORDER BY id ASC")
    .all(status) as { id: number }[];
  return ids.map(({ id }) => getApplicationView(db, id)!);
}

export function insertReviewDecision(
  db: Db,
  r: { applicationId: number; reviewerName: string; decision: string; reason: string; decidedAt: string },
): void {
  db.prepare(
    "INSERT INTO review_decisions (application_id, reviewer_name, decision, reason, decided_at) VALUES (?, ?, ?, ?, ?)",
  ).run(r.applicationId, r.reviewerName, r.decision, r.reason, r.decidedAt);
}

export function countReviewDecisions(db: Db, applicationId: number): number {
  const row = db
    .prepare("SELECT COUNT(*) AS n FROM review_decisions WHERE application_id = ?")
    .get(applicationId) as { n: number };
  return row.n;
}
