/**
 * Rules engine for ONE document: R5 -> R1 -> R2/R3 -> R4.
 *
 * Pure function: no AI, no database, no clock. The AI's output arrives as an
 * ExtractionResult and is treated as untrusted — every value is checked here.
 * The AI never decides; this function does.
 */
import type { ExtractedFields, ExtractionResult, RuleReason, RuleResult, Slot } from "../contracts.js";
import { ADDRESS_MAX_AGE_MONTHS, EXPECTED_TYPE } from "./config.js";
import { isExpiredOn, isIssuedWithinMonths, isValidIsoDate } from "./dates.js";
import { matchesAfterNormalising } from "./normalise.js";

/** What the customer typed on the application form. */
export interface FormDetails {
  fullName: string;
  address: string;
}

export interface DocumentEvaluation {
  result: RuleResult;
  reasons: RuleReason[];
}

const PASS: DocumentEvaluation = { result: "PASS", reasons: [] };

function needsReview(rule: RuleReason["rule"], message: string): DocumentEvaluation {
  return { result: "NEEDS_REVIEW", reasons: [{ rule, message }] };
}

function fixNeeded(rule: RuleReason["rule"], message: string): DocumentEvaluation {
  return { result: "FIX_NEEDED", reasons: [{ rule, message }] };
}

/**
 * R5 (completeness): the fields each slot needs, which must be present and well-formed.
 * ASSUMED: an identity document needs a name and expiry date; a proof of address
 * needs a name, address and issue date.
 */
function checkCompleteness(slot: Slot, f: ExtractedFields, submissionDate: string): DocumentEvaluation | null {
  const unreadable = needsReview("R5", "We could not read this document reliably. A team member will check it.");

  if (f.documentType === null || f.fullName === null || f.fullName.trim() === "") return unreadable;

  if (slot === "identity") {
    if (f.expiryDate === null || !isValidIsoDate(f.expiryDate)) return unreadable;
  } else {
    if (f.address === null || f.address.trim() === "") return unreadable;
    if (f.issueDate === null || !isValidIsoDate(f.issueDate)) return unreadable;
    // PENDING SQUAD CONFIRMATION (option a): an issue date after the submission
    // date is suspicious (typo or altered document), so a human checks it.
    if (f.issueDate > submissionDate) {
      return needsReview("R5", "The issue date on this document is in the future. A team member will check it.");
    }
  }
  return null; // complete
}

export function evaluateDocument(
  slot: Slot,
  extraction: ExtractionResult,
  form: FormDetails,
  submissionDate: string,
): DocumentEvaluation {
  // AI failed (timeout, invalid output, no text, provider error) -> a human checks it.
  if (!extraction.ok) {
    return needsReview("R5", "We could not read this document automatically. A team member will check it.");
  }
  const f = extraction.fields;

  // R5 (basic): we need at least the document type to know what we're looking at.
  if (f.documentType === null) {
    return needsReview("R5", "We could not read this document reliably. A team member will check it.");
  }

  // R1: right kind of document for this slot? Checked BEFORE the slot-specific fields,
  // because a wrong document naturally lacks them (an address proof has no expiry date)
  // and the customer should be told the real problem: wrong document.
  if (f.documentType !== EXPECTED_TYPE[slot]) {
    const wanted = slot === "identity" ? "an identity document" : "a proof of address";
    return fixNeeded("R1", `This doesn't look like ${wanted}. Please upload the correct document.`);
  }

  // R5 (full): the fields this slot needs, present and well-formed, before any rule uses them.
  const incomplete = checkCompleteness(slot, f, submissionDate);
  if (incomplete) return incomplete;

  // R2 / R3: in date? The customer can fix these by uploading a newer document.
  if (slot === "address" && !isIssuedWithinMonths(f.issueDate!, submissionDate, ADDRESS_MAX_AGE_MONTHS)) {
    return fixNeeded(
      "R2",
      `Your proof of address must be issued within the last ${ADDRESS_MAX_AGE_MONTHS} months. Please upload a more recent one.`,
    );
  }
  if (slot === "identity" && isExpiredOn(f.expiryDate!, submissionDate)) {
    return fixNeeded("R3", "Your identity document has expired. Please upload one that is still valid.");
  }

  // R4: does it match the form? A difference may be legitimate, so a human decides.
  const reasons: RuleReason[] = [];
  if (!matchesAfterNormalising(form.fullName, f.fullName!)) {
    reasons.push({ rule: "R4", message: "The name on this document differs from your application. A team member will check it." });
  }
  if (slot === "address" && !matchesAfterNormalising(form.address, f.address!)) {
    reasons.push({ rule: "R4", message: "The address on this document differs from your application. A team member will check it." });
  }
  if (reasons.length > 0) return { result: "NEEDS_REVIEW", reasons };

  return PASS;
}
