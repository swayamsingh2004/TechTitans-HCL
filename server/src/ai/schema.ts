import { z } from "zod";
import type { ExtractedFields } from "../contracts.js";

/** A real calendar date written as YYYY-MM-DD (e.g. rejects 2026-02-30 and 15/10/2026). */
const isoDate = z.iso.date();

/** Non-empty text; the prompt asks for null (not "") when a value is not found. */
const text = z.string().trim().min(1);

/**
 * Validates the AI's JSON output. LLM output is untrusted input (CLAUDE.md §3).
 * - strictObject: unexpected keys (e.g. "valid": true from a prompt injection) fail validation.
 * - Every key is required; null is the only way to say "not found".
 */
export const extractedFieldsSchema = z.strictObject({
  documentType: z.enum(["identity_document", "proof_of_address", "other"]).nullable(),
  fullName: text.nullable(),
  address: text.nullable(),
  issueDate: isoDate.nullable(),
  expiryDate: isoDate.nullable(),
});

// Compile-time guard: `tsc` fails here if this schema and ExtractedFields in contracts.ts drift apart.
type SameType<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const schemaMatchesContract: SameType<z.infer<typeof extractedFieldsSchema>, ExtractedFields> = true;
void schemaMatchesContract;
