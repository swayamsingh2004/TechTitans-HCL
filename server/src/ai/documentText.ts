/**
 * Uploaded file -> plain text (decision 31). Plain code, no LLM.
 *
 *   pdf  -> its text layer (pdf-parse); if there is none (a scan) -> render pages -> OCR
 *   png / jpeg -> OCR
 *
 * OCR = tesseract.js, English only. The English language data (~5 MB) is downloaded
 * once on first use and cached in server/data/ocr-cache/ (git-ignored); after that it
 * works offline.
 *
 * Never throws: anything unreadable, failing or too slow returns "", which the API
 * turns into NO_TEXT -> NEEDS_REVIEW (a human checks it).
 */
import { mkdirSync } from "node:fs";
import { PDFParse } from "pdf-parse";
import { createWorker, type Worker } from "tesseract.js";
import type { DocumentKind, DocumentToText } from "../contracts.js";
import { pdfToText } from "./pdfText.js";

/** ASSUMED: the longest a customer should wait for OCR before a human takes over. */
export const OCR_TIMEOUT_MS = 20_000;
/** Scans longer than this are only partly read; the rest goes to the reviewer. */
export const MAX_OCR_PAGES = 3;

export interface DocumentTextDeps {
  pdfToText: (pdf: Buffer) => Promise<string>;
  /** Renders the first pages of a PDF as PNG images. */
  renderPdfPages: (pdf: Buffer, maxPages: number) => Promise<Buffer[]>;
  /** Reads the text in one image. May throw. */
  ocr: (image: Buffer) => Promise<string>;
  timeoutMs?: number;
}

/** Builds documentToText around injectable parts, so tests need no real OCR. */
export function createDocumentToText(deps: DocumentTextDeps): DocumentToText {
  const timeoutMs = deps.timeoutMs ?? OCR_TIMEOUT_MS;

  async function toText(file: Buffer, kind: DocumentKind): Promise<string> {
    if (kind === "pdf") {
      const text = await deps.pdfToText(file);
      if (text.trim() !== "") return text; // normal text PDF: no OCR needed
      const pages = await deps.renderPdfPages(file, MAX_OCR_PAGES); // scanned PDF
      const texts: string[] = [];
      for (const page of pages) texts.push(await deps.ocr(page));
      return texts.join("\n").trim();
    }
    return (await deps.ocr(file)).trim(); // png / jpeg
  }

  return async (file, kind) => {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<string>((resolve) => {
      timer = setTimeout(() => resolve(""), timeoutMs); // too slow -> a human reads it
    });
    try {
      return await Promise.race([toText(file, kind), timeout]);
    } catch {
      return ""; // corrupt image, render failure, OCR error -> NEEDS_REVIEW
    } finally {
      clearTimeout(timer);
    }
  };
}

// ---------- Real implementations ----------

/** Renders up to `maxPages` PDF pages to PNG at 2x scale (sharper text for OCR). */
export async function renderPdfPages(pdf: Buffer, maxPages: number): Promise<Buffer[]> {
  const parser = new PDFParse({ data: new Uint8Array(pdf) });
  try {
    const shots = await parser.getScreenshot({ scale: 2, first: maxPages, imageBuffer: true, imageDataUrl: false });
    return shots.pages.map((p) => Buffer.from(p.data));
  } finally {
    await parser.destroy().catch(() => undefined);
  }
}

let workerPromise: Promise<Worker> | undefined;

/** One shared OCR worker, created on first use (creating one takes a few seconds). */
function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    const cachePath = "data/ocr-cache";
    mkdirSync(cachePath, { recursive: true });
    workerPromise = createWorker("eng", 1, { cachePath });
    workerPromise.catch(() => {
      workerPromise = undefined; // e.g. no internet on first run: try again next time
    });
  }
  return workerPromise;
}

export async function tesseractOcr(image: Buffer): Promise<string> {
  const worker = await getWorker();
  const { data } = await worker.recognize(image);
  return data.text;
}

/** The function the API uses (signature from contracts.ts). */
export const documentToText: DocumentToText = createDocumentToText({
  pdfToText,
  renderPdfPages,
  ocr: tesseractOcr,
});
