import { mkdirSync } from "node:fs";
import { createApp } from "./app.js";
import { stubExtractFields, stubPdfToText } from "./aiStub.js";
import { openDatabase } from "./db.js";

const port = Number(process.env.PORT ?? 3001);

mkdirSync("data", { recursive: true });
const db = openDatabase(process.env.DB_PATH ?? "data/onboarding.db");

// TODO when Tanishk's module is merged: replace both stubs with the real functions from ./ai/.
const app = createApp({
  db,
  pdfToText: stubPdfToText,
  extractFields: stubExtractFields,
  now: () => new Date(),
  webOrigin: process.env.WEB_ORIGIN ?? "http://localhost:5173",
});

app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});
