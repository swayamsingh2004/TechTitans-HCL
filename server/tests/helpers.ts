/**
 * Test setup: in-memory database, fixed clock, and a FAKE AI that returns
 * fields based on a keyword inside the fake PDF. No network, no real PDFs.
 */
import { createApp, type AppDeps } from "../src/app.js";
import type { ExtractedFields, ExtractFields } from "../src/contracts.js";
import { openDatabase } from "../src/db.js";

/** Fixed "now": submission date 2026-12-01, as in the design's test scenarios. */
export const NOW = new Date("2026-12-01T10:00:00Z");

/** A minimal fake "PDF": the magic header followed by a keyword the fake AI understands. */
export function fakePdf(keyword: string): Buffer {
  return Buffer.from(`%PDF-1.4\n${keyword}`);
}

const ID: ExtractedFields = {
  documentType: "identity_document",
  fullName: "Priya Sharma",
  address: null,
  issueDate: "2022-01-10",
  expiryDate: "2029-06-30",
};
const ADDRESS: ExtractedFields = {
  documentType: "proof_of_address",
  fullName: "Priya Sharma",
  address: "12 Park Street, Pune",
  issueDate: "2026-10-15",
  expiryDate: null,
};

/** Fake AI: keyword in the text -> canned result. */
export const fakeExtract: ExtractFields = async (text) => {
  if (text.includes("VALID_ID")) return { ok: true, fields: ID };
  if (text.includes("VALID_ADDRESS")) return { ok: true, fields: ADDRESS };
  if (text.includes("OLD_ADDRESS")) return { ok: true, fields: { ...ADDRESS, issueDate: "2026-08-31" } };
  if (text.includes("INITIAL_NAME_ID")) return { ok: true, fields: { ...ID, fullName: "P. Sharma" } };
  if (text.includes("AI_TIMEOUT")) return { ok: false, reason: "TIMEOUT" };
  if (text.includes("AI_THROWS")) throw new Error("contract broken");
  return { ok: false, reason: "INVALID_OUTPUT" };
};

/** Fake text extraction: everything after the %PDF- header line; "CORRUPT" throws, "SCANNED" is empty. */
export async function fakePdfToText(pdf: Buffer): Promise<string> {
  const text = pdf.toString("utf8").split("\n").slice(1).join("\n");
  if (text.includes("CORRUPT")) throw new Error("bad pdf");
  if (text.includes("SCANNED")) return "";
  return text;
}

export function makeApp(overrides: Partial<AppDeps> = {}) {
  const db = openDatabase(":memory:");
  const app = createApp({
    db,
    pdfToText: fakePdfToText,
    extractFields: fakeExtract,
    now: () => NOW,
    uploadsPerMinute: 1000,
    ...overrides,
  });
  return { app, db };
}

export const VALID_FORM = { fullName: "Priya Sharma", address: "12 Park Street, Pune", dateOfBirth: "1995-04-12" };
