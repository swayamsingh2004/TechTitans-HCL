/**
 * API types used by the UI.
 * MIRROR of the "API response shapes" in server/src/contracts.ts (owner: Swayam).
 * Do not change shapes here on your own — change contracts.ts first (via its owner), then copy.
 * AI-internal types (ExtractionResult, ExtractFields) are deliberately NOT copied: the UI never sees them.
 */

// ---------- Domain values ----------

export type Slot = 'identity' | 'address'

export type DocumentType = 'identity_document' | 'proof_of_address' | 'other'

/** Per-document result produced ONLY by the rules engine on the server. */
export type RuleResult = 'PASS' | 'FIX_NEEDED' | 'NEEDS_REVIEW'

export type ApplicationStatus =
  | 'AWAITING_DOCUMENTS'
  | 'FIX_NEEDED'
  | 'NEEDS_REVIEW'
  | 'DOCUMENTS_ACCEPTED'
  | 'APPROVED'
  | 'NEW_DOCUMENT_REQUESTED'

/** Fields the AI extracted from one document. null = not found (never guessed). Dates are "YYYY-MM-DD". */
export interface ExtractedFields {
  documentType: DocumentType | null
  fullName: string | null
  address: string | null
  issueDate: string | null
  expiryDate: string | null
}

// ---------- API response shapes ----------

export interface RuleReason {
  rule: 'R1' | 'R2' | 'R3' | 'R4' | 'R5'
  message: string
}

export interface DocumentView {
  id: number
  slot: Slot
  result: RuleResult
  reasons: RuleReason[]
  extracted: ExtractedFields | null // null when extraction failed
  uploadedAt: string // ISO timestamp
}

export interface ApplicationView {
  id: number
  fullName: string
  address: string
  dateOfBirth: string // YYYY-MM-DD
  status: ApplicationStatus
  createdAt: string
  /** Latest document per slot. */
  documents: Partial<Record<Slot, DocumentView>>
}

/** POST /applications — request body */
export interface CreateApplicationRequest {
  fullName: string
  address: string
  dateOfBirth: string // YYYY-MM-DD
}

/** POST /applications/:id/review — request body (reason is mandatory) */
export interface ReviewDecisionRequest {
  decision: 'APPROVE' | 'REQUEST_NEW_DOCUMENT'
  reason: string
  reviewerName: string
}

/** GET /review-queue — response */
export type ReviewQueueResponse = ApplicationView[]

/** Every error response from the API. */
export interface ApiError {
  error: string
}
