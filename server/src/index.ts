import { mkdirSync } from "node:fs";
import { createApp } from "./app.js";
import { extractFields } from "./ai/extract.js";
import { documentToText } from "./ai/documentText.js";
import { openDatabase } from "./db.js";

const port = Number(process.env.PORT ?? 3001);

mkdirSync("data", { recursive: true });
const db = openDatabase(process.env.DB_PATH ?? "data/onboarding.db");

// File -> text: PDF text layer, or OCR for images and scanned PDFs (decision 31).
// Text -> fields: LLM_MODE=live calls Groq (decision 32); anything else uses the offline mock.
const app = createApp({
  db,
  documentToText,
  extractFields,
  now: () => new Date(),
  webOrigin: process.env.WEB_ORIGIN ?? "http://localhost:5173",
});

app.listen(port, () => {
  console.log(`API listening on http://localhost:${port} (LLM_MODE=${process.env.LLM_MODE ?? "mock"})`);
});
