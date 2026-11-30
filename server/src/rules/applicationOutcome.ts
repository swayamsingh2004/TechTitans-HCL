/**
 * R6: the application's status from its latest document results.
 * Pure function. Reviewer decisions (APPROVED, NEW_DOCUMENT_REQUESTED) are set
 * by the API when a human decides, not here.
 *
 * Priority (decision 18 — customer actions come before human review):
 *   1. any FIX_NEEDED          -> FIX_NEEDED          (customer fixes first)
 *   2. a slot with no document -> AWAITING_DOCUMENTS  (customer still has to upload)
 *   3. any NEEDS_REVIEW        -> NEEDS_REVIEW        (now a reviewer looks)
 *   4. everything PASS         -> DOCUMENTS_ACCEPTED
 */
import type { ApplicationStatus, RuleResult, Slot } from "../contracts.js";

const ALL_SLOTS: Slot[] = ["identity", "address"];

export function applicationOutcome(latest: Partial<Record<Slot, RuleResult>>): ApplicationStatus {
  const results = ALL_SLOTS.map((slot) => latest[slot]);

  if (results.includes("FIX_NEEDED")) return "FIX_NEEDED";
  if (results.includes(undefined)) return "AWAITING_DOCUMENTS";
  if (results.includes("NEEDS_REVIEW")) return "NEEDS_REVIEW";
  return "DOCUMENTS_ACCEPTED";
}
