/**
 * TEMPORARY stand-ins until Tanishk's AI module (server/src/ai/) is merged.
 * They are honest failures, not fake successes: with these, every upload
 * becomes NEEDS_REVIEW. Swap them in index.ts for the real functions.
 */
import type { ExtractFields } from "./contracts.js";

/** Stand-in for PDF text extraction (real one: pdf-parse, owned by Tanishk). */
export async function stubPdfToText(_pdf: Buffer): Promise<string> {
  return "";
}

/** Stand-in for AI extraction (real one: Grok / mock mode, owned by Tanishk). */
export const stubExtractFields: ExtractFields = async () => ({ ok: false, reason: "PROVIDER_ERROR" });
