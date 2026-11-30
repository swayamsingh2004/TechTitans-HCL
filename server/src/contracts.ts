/**
 * Shared contracts — the single source of truth for how the parts connect.
 * Owner: Swayam. Others build against these; propose changes instead of editing.
 *
 *   AI module (Tanishk)  --ExtractionResult-->  rules engine (Swayam)
 *   API (Swayam)         --API response types--> React UI (Raghav, mirrored in web/src/api/types.ts)
 */

// ---------- Domain values ----------

/** Which upload slot a document is for (decision 9: two types in scope). */
export type Slot = "identity" | "address";

/** What the AI says the document is. "other" = recognised as neither. */
export type DocumentType = "identity_document" | "proof_of_address" | "other";

/** Per-document result produced ONLY by the rules engine. */
export type RuleResult = "PASS" | "FIX_NEEDED" | "NEEDS_REVIEW";

/** Overall application status (rule R6 plus human review). */
export type ApplicationStatus =
  | "AWAITING_DOCUMENTS" // created, not every slot has a document yet
  | "FIX_NEEDED" // at least one document the customer must fix
  | "NEEDS_REVIEW" // waiting for a human reviewer
  | "DOCUMENTS_ACCEPTED" // every document PASS
  | "APPROVED" // reviewer approved
  | "NEW_DOCUMENT_REQUESTED"; // reviewer asked for a new document

// ---------- AI module -> rules engine ----------

/**
 * Fields the AI extracts from ONE document's text.
 * Any field the AI cannot find is null — never guessed.
 * Dates are ISO strings "YYYY-MM-DD".
 */
export interface ExtractedFields {
  documentType: DocumentType | null;
  fullName: string | null;
  address: string | null;
  issueDate: string | null;
  expiryDate: string | null;
}

/**
 * What the AI module returns. It never throws to the caller:
 * any failure (timeout, bad JSON after one retry, empty text) becomes { ok: false }.
 * The rules engine turns { ok: false } into NEEDS_REVIEW.
 */
export type ExtractionResult =
  | { ok: true; fields: ExtractedFields }
  | { ok: false; reason: ExtractionFailure };

export type ExtractionFailure =
  | "TIMEOUT"
  | "INVALID_OUTPUT" // JSON missing, malformed, or failed the zod schema
  | "NO_TEXT" // PDF had no extractable text (e.g. a scan)
  | "PROVIDER_ERROR"; // network / API error

/** Signature the AI module must export (implemented in server/src/ai/). */
export type ExtractFields = (documentText: string, slot: Slot) => Promise<ExtractionResult>;

// ---------- Upload -> text (decision 31: OCR for images and scanned PDFs) ----------

/** File kind, detected by the API from the file's first bytes (never from its name). */
export type DocumentKind = "pdf" | "png" | "jpeg";

/**
 * Turns an uploaded file into plain text (implemented in server/src/ai/):
 * - pdf: the text layer; if there is none (a scan), OCR of the page images
 * - png / jpeg: OCR of the image
 * Returns "" when nothing readable is found. Must never throw.
 */
export type DocumentToText = (file: Buffer, kind: DocumentKind) => Promise<string>;

// ---------- API response shapes (mirrored in web/src/api/types.ts) ----------

/** One reason a rule gave, written for the customer or reviewer to read. */
export interface RuleReason {
  rule: "R1" | "R2" | "R3" | "R4" | "R5";
  message: string;
}

export interface DocumentView {
  id: number;
  slot: Slot;
  result: RuleResult;
  reasons: RuleReason[];
  extracted: ExtractedFields | null; // null when extraction failed
  uploadedAt: string; // ISO timestamp
}

export interface ApplicationView {
  id: number;
  fullName: string;
  address: string;
  dateOfBirth: string; // YYYY-MM-DD
  status: ApplicationStatus;
  createdAt: string;
  /** Latest document per slot (older uploads are kept in the database as history). */
  documents: Partial<Record<Slot, DocumentView>>;
}

/** POST /applications — request body */
export interface CreateApplicationRequest {
  fullName: string;
  address: string;
  dateOfBirth: string; // YYYY-MM-DD
}

/** POST /applications/:id/review — request body (reason is mandatory) */
export interface ReviewDecisionRequest {
  decision: "APPROVE" | "REQUEST_NEW_DOCUMENT";
  reason: string;
  reviewerName: string;
}

/** GET /review-queue — response */
export type ReviewQueueResponse = ApplicationView[];

/** Every error response from the API. */
export interface ApiError {
  error: string;
}
