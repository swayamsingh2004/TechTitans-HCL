/**
 * Business-rule settings. All values are ASSUMED (the brief gives none) and
 * configurable — they are not regulatory facts. See docs/02-design.md, decisions 9-14 and 26.
 */
import type { DocumentType, Slot } from "../contracts.js";

/** R2: proof of address must be issued within this many months (inclusive, decision 26). */
export const ADDRESS_MAX_AGE_MONTHS = 3;

/** R1: the document type each upload slot expects (decision 9). */
export const EXPECTED_TYPE: Record<Slot, DocumentType> = {
  identity: "identity_document",
  address: "proof_of_address",
};
