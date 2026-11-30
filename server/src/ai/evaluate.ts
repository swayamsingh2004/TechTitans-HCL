/**
 * AI evaluation: runs every sample PDF through the real pipeline (pdfToText -> extractFields)
 * and compares the result field by field with samples/expected.json.
 * Prints a markdown table for docs/03-testing.md.
 *
 * Run from server/:
 *   live (real Groq, key in ../.env):  npx tsx --env-file=../.env src/ai/evaluate.ts
 *   mock (simulated, no network):      npx tsx src/ai/evaluate.ts
 */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import type { ExtractedFields, ExtractionResult, Slot } from "../contracts.js";
import { extractFields, LLM_MODEL } from "./extract.js";
import { pdfToText } from "./pdfText.js";

const FIELDS: (keyof ExtractedFields)[] = ["documentType", "fullName", "address", "issueDate", "expiryDate"];
const TEXT_FIELDS = new Set<keyof ExtractedFields>(["fullName", "address"]);

/** Names and addresses: ignore case and extra spaces. Everything else must match exactly. */
function sameValue(field: keyof ExtractedFields, expected: string | null, actual: string | null): boolean {
  if (expected === null || actual === null) return expected === actual;
  if (!TEXT_FIELDS.has(field)) return expected === actual;
  const normalise = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
  return normalise(expected) === normalise(actual);
}

/** The fields that differ, as "field: expected X, got Y". A failed extraction counts every field as wrong. */
export function compareFields(expected: ExtractedFields, result: ExtractionResult): string[] {
  if (!result.ok) return FIELDS.map((f) => `${f}: no result (${result.reason})`);
  return FIELDS.filter((f) => !sameValue(f, expected[f], result.fields[f])).map(
    (f) => `${f}: expected ${JSON.stringify(expected[f])}, got ${JSON.stringify(result.fields[f])}`,
  );
}

interface Sample {
  file: string;
  slot: Slot;
  scenario: string;
  expected: ExtractedFields;
}

async function main() {
  const samplesDir = new URL("../../../samples/", import.meta.url);
  const { samples } = JSON.parse(readFileSync(new URL("expected.json", samplesDir), "utf8")) as { samples: Sample[] };
  const mode = process.env.LLM_MODE === "live" ? `live (Groq ${LLM_MODEL})` : "mock (SIMULATED)";

  const rows: string[] = [];
  let correctFields = 0;
  for (const sample of samples) {
    const text = await pdfToText(readFileSync(new URL(sample.file, samplesDir)));
    const result = await extractFields(text, sample.slot);
    const mismatches = compareFields(sample.expected, result);
    correctFields += FIELDS.length - mismatches.length;
    const outcome = result.ok ? "ok" : `failed: ${result.reason}`;
    const details = mismatches.length === 0 ? "-" : mismatches.join("; ").replace(/\|/g, "\\|");
    rows.push(
      `| ${sample.file} | ${sample.scenario} | ${outcome} | ${FIELDS.length - mismatches.length}/${FIELDS.length} | ${details} |`,
    );
  }

  const totalFields = samples.length * FIELDS.length;
  console.log(`AI evaluation, mode: ${mode}, run ${new Date().toISOString()}\n`);
  console.log("| Sample | Scenario | Extraction | Fields correct | Mismatches |");
  console.log("|---|---|---|---|---|");
  rows.forEach((row) => console.log(row));
  console.log(`\nField accuracy: ${correctFields}/${totalFields} (${((100 * correctFields) / totalFields).toFixed(1)}%)`);
}

// Run only when executed directly (not when imported by the tests).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main();
}
