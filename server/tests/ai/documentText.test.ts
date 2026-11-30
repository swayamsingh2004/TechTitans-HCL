import { describe, it, expect } from "vitest";
import { createDocumentToText, type DocumentTextDeps } from "../../src/ai/documentText.js";

/** Fakes record what was called, so tests can check OCR is used only when needed. */
function setup(overrides: Partial<DocumentTextDeps> = {}) {
  const calls = { ocr: 0, render: 0 };
  const deps: DocumentTextDeps = {
    pdfToText: async (pdf) => (pdf.toString().includes("TEXT_LAYER") ? "Full name: Priya Sharma" : ""),
    renderPdfPages: async () => {
      calls.render++;
      return [Buffer.from("page1"), Buffer.from("page2")];
    },
    ocr: async (img) => {
      calls.ocr++;
      return `ocr(${img.toString()})`;
    },
    timeoutMs: 200,
    ...overrides,
  };
  return { toText: createDocumentToText(deps), calls };
}

describe("documentToText (decision 31: OCR)", () => {
  it("text PDF -> uses the text layer, no OCR", async () => {
    const { toText, calls } = setup();
    expect(await toText(Buffer.from("%PDF TEXT_LAYER"), "pdf")).toBe("Full name: Priya Sharma");
    expect(calls).toEqual({ ocr: 0, render: 0 });
  });

  it("scanned PDF (no text layer) -> renders pages and OCRs each", async () => {
    const { toText, calls } = setup();
    expect(await toText(Buffer.from("%PDF scan"), "pdf")).toBe("ocr(page1)\nocr(page2)");
    expect(calls).toEqual({ ocr: 2, render: 1 });
  });

  it("PNG image -> OCR", async () => {
    const { toText } = setup();
    expect(await toText(Buffer.from("png-bytes"), "png")).toBe("ocr(png-bytes)");
  });

  it("JPEG image -> OCR", async () => {
    const { toText } = setup();
    expect(await toText(Buffer.from("jpg-bytes"), "jpeg")).toBe("ocr(jpg-bytes)");
  });

  it("blank image (OCR finds only whitespace) -> empty string", async () => {
    const { toText } = setup({ ocr: async () => "  \n  " });
    expect(await toText(Buffer.from("blank"), "png")).toBe("");
  });

  it("corrupt image (OCR throws) -> empty string, never throws", async () => {
    const { toText } = setup({
      ocr: async () => {
        throw new Error("bad image");
      },
    });
    await expect(toText(Buffer.from("garbage"), "jpeg")).resolves.toBe("");
  });

  it("PDF that cannot be rendered -> empty string, never throws", async () => {
    const { toText } = setup({
      renderPdfPages: async () => {
        throw new Error("render failed");
      },
    });
    await expect(toText(Buffer.from("%PDF broken"), "pdf")).resolves.toBe("");
  });

  it("OCR slower than the time limit -> empty string (a human reads it)", async () => {
    const { toText } = setup({ ocr: () => new Promise((resolve) => setTimeout(() => resolve("late"), 1000)) });
    const started = Date.now();
    expect(await toText(Buffer.from("slow"), "png")).toBe("");
    expect(Date.now() - started).toBeLessThan(900); // gave up at ~200 ms, did not wait for OCR
  });
});
