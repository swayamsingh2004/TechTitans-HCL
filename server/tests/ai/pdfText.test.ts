import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { extractPdfText, pdfToText } from "../../src/ai/pdfText.js";

const sample = (name: string) => readFileSync(new URL(`../../../samples/${name}`, import.meta.url));

describe("extractPdfText", () => {
  it("returns the text of a text-based PDF, including accented letters", async () => {
    const result = await extractPdfText(sample("07-multipart-name.pdf"));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.text).toContain("Customer: María José García López");
      expect(result.text).not.toContain("1 of 1"); // no page-number markers
    }
  });

  it("returns NO_TEXT for a PDF page with no text (like a scan)", async () => {
    expect(await extractPdfText(sample("11-no-text.pdf"))).toEqual({ ok: false, reason: "NO_TEXT" });
  });

  it("returns NO_TEXT instead of throwing for a corrupt PDF", async () => {
    const corrupt = new TextEncoder().encode("%PDF-1.4 this is not really a pdf");
    expect(await extractPdfText(corrupt)).toEqual({ ok: false, reason: "NO_TEXT" });
  });

  it("returns NO_TEXT for a zero-byte file", async () => {
    expect(await extractPdfText(new Uint8Array(0))).toEqual({ ok: false, reason: "NO_TEXT" });
  });
});

describe("pdfToText (adapter for the API's AppDeps.pdfToText)", () => {
  it("returns the text of a readable PDF", async () => {
    expect(await pdfToText(sample("01-valid-id.pdf"))).toContain("Full name: Priya Sharma");
  });

  it("returns an empty string (never throws) for blank or corrupt PDFs", async () => {
    expect(await pdfToText(sample("11-no-text.pdf"))).toBe("");
    expect(await pdfToText(new TextEncoder().encode("%PDF-1.4 broken"))).toBe("");
  });
});
