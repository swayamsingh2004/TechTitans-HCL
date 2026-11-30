import { mkdirSync } from "node:fs";
import { createApp } from "./app.js";
import { extractFields } from "./ai/extract.js";
import { pdfToText } from "./ai/pdfText.js";
import { openDatabase } from "./db.js";

const port = Number(process.env.PORT ?? 3001);

mkdirSync("data", { recursive: true });
const db = openDatabase(process.env.DB_PATH ?? "data/onboarding.db");

// AI module (Tanishk): LLM_MODE=live calls Grok; anything else uses the offline mock.
// TEMPORARY until Tanishk's OCR (decision 31) is merged: PDFs use the text layer,
// images return "" -> NEEDS_REVIEW. Replace with his documentToText.
const app = createApp({
  db,
  documentToText: async (file, kind) => (kind === "pdf" ? pdfToText(file) : ""),
  extractFields,
  now: () => new Date(),
  webOrigin: process.env.WEB_ORIGIN ?? "http://localhost:5173",
});

app.listen(port, () => {
  console.log(`API listening on http://localhost:${port} (LLM_MODE=${process.env.LLM_MODE ?? "mock"})`);
});
