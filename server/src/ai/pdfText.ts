import { PDFParse } from "pdf-parse";
import type { ExtractionFailure } from "../contracts.js";

/** Text of a PDF, or NO_TEXT when there is nothing readable (scan, blank or corrupt file). */
export type PdfTextResult =
  | { ok: true; text: string }
  | { ok: false; reason: Extract<ExtractionFailure, "NO_TEXT"> };

/**
 * Extracts the plain text of a PDF with pdf-parse. Plain code, no AI.
 * Never throws: a PDF that cannot be parsed is treated the same as one with no text,
 * so the rules engine sends it to NEEDS_REVIEW instead of the request crashing (NT-07, NT-08).
 */
export async function extractPdfText(pdf: Uint8Array): Promise<PdfTextResult> {
  let parser: PDFParse | undefined;
  try {
    // Copy the bytes: pdf.js may take over (detach) the buffer it is given,
    // and a Node Buffer can share memory with other data.
    parser = new PDFParse({ data: new Uint8Array(pdf) });
    // Default pageJoiner adds "-- 1 of 1 --" markers, which would make a blank PDF look non-empty.
    const result = await parser.getText({ pageJoiner: "\n" });
    const text = result.text.trim();
    return text.length > 0 ? { ok: true, text } : { ok: false, reason: "NO_TEXT" };
  } catch {
    return { ok: false, reason: "NO_TEXT" };
  } finally {
    // Free pdf.js resources; a failure while cleaning up must not hide the result.
    await parser?.destroy().catch(() => undefined);
  }
}

/**
 * Same as extractPdfText, in the shape the API's AppDeps.pdfToText expects:
 * the text, or "" when there is none (the API turns "" into NO_TEXT). Never throws.
 */
export async function pdfToText(pdf: Uint8Array): Promise<string> {
  const result = await extractPdfText(pdf);
  return result.ok ? result.text : "";
}
