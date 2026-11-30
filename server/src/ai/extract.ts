import { readFileSync } from "node:fs";
import { z } from "zod";
import type { ExtractFields, ExtractionResult, Slot } from "../contracts.js";
import { buildPrompt, type Prompt } from "./prompt.js";
import { extractedFieldsSchema } from "./schema.js";

// Values checked against xAI's docs on 2026-11-30 (docs.x.ai: Responses API, models page).
export const XAI_RESPONSES_URL = "https://api.x.ai/v1/responses";
export const XAI_MODEL = "grok-4.20-0309-non-reasoning";
export const TIMEOUT_MS = 15_000; // decision 20 (ASSUMED acceptable to customers)
const MAX_ATTEMPTS = 2; // the first try + at most 1 retry

/** Sends one prompt to a model and resolves with its raw text answer. May throw. */
export type CallModel = (prompt: Prompt, slot: Slot, signal: AbortSignal) => Promise<string>;

// ---------- Output checking (same path for live and mock) ----------

/** Raw model text -> validated fields, or INVALID_OUTPUT. LLM output is untrusted input. */
export function parseModelOutput(raw: string): ExtractionResult {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, reason: "INVALID_OUTPUT" };
  }
  const parsed = extractedFieldsSchema.safeParse(json);
  return parsed.success ? { ok: true, fields: parsed.data } : { ok: false, reason: "INVALID_OUTPUT" };
}

// ---------- One attempt with a timeout ----------

const TIMED_OUT = Symbol("timed out"); // a symbol can never be confused with a real model answer

async function attemptOnce(
  callModel: CallModel,
  prompt: Prompt,
  slot: Slot,
  timeoutMs: number,
): Promise<ExtractionResult> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<typeof TIMED_OUT>((resolve) => {
    timer = setTimeout(() => {
      resolve(TIMED_OUT);
      controller.abort(); // also cancel the HTTP request so it does not keep running
    }, timeoutMs);
  });

  let raw: string | typeof TIMED_OUT;
  try {
    raw = await Promise.race([callModel(prompt, slot, controller.signal), timeout]);
  } catch {
    return { ok: false, reason: "PROVIDER_ERROR" };
  } finally {
    clearTimeout(timer);
  }
  return raw === TIMED_OUT ? { ok: false, reason: "TIMEOUT" } : parseModelOutput(raw);
}

// ---------- Retry wrapper ----------

/**
 * Builds an ExtractFields function around any model. It never throws: every failure becomes
 * { ok: false, reason }, which the rules engine turns into NEEDS_REVIEW.
 */
export function createExtractFields(options: { callModel: CallModel; timeoutMs?: number }): ExtractFields {
  const timeoutMs = options.timeoutMs ?? TIMEOUT_MS;

  return async (documentText, slot) => {
    if (documentText.trim().length === 0) return { ok: false, reason: "NO_TEXT" };

    try {
      const prompt = buildPrompt(documentText, slot);
      let result: ExtractionResult = { ok: false, reason: "PROVIDER_ERROR" };
      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        result = await attemptOnce(options.callModel, prompt, slot, timeoutMs);
        if (result.ok) return result;
        // Log only the reason code: never document text, personal data or the API key.
        console.warn(`[ai] extraction attempt ${attempt}/${MAX_ATTEMPTS} failed: ${result.reason}`);
      }
      return result;
    } catch {
      return { ok: false, reason: "PROVIDER_ERROR" }; // last-resort guard: never crash the request
    }
  };
}

// ---------- Live model: Grok via the xAI Responses API ----------

/** Wraps a JSON Schema so the value may also be null. */
const nullable = (schema: object) => ({ anyOf: [schema, { type: "null" }] });
const isoDatePattern = { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" };

/** Asks xAI to return exactly our shape. zod still re-checks it (e.g. real calendar dates). */
export const OUTPUT_JSON_SCHEMA = {
  type: "object",
  properties: {
    documentType: nullable({ type: "string", enum: ["identity_document", "proof_of_address", "other"] }),
    fullName: nullable({ type: "string" }),
    address: nullable({ type: "string" }),
    issueDate: nullable(isoDatePattern),
    expiryDate: nullable(isoDatePattern),
  },
  required: ["documentType", "fullName", "address", "issueDate", "expiryDate"],
  additionalProperties: false,
};

/** Only the parts of the xAI response we read; other keys are allowed and ignored. */
const xaiResponseSchema = z.object({
  status: z.string(),
  output: z.array(
    z.object({
      type: z.string(),
      content: z.array(z.object({ type: z.string(), text: z.string().optional() })).optional(),
    }),
  ),
});

export const callXai: CallModel = async (prompt, _slot, signal) => {
  const apiKey = process.env.XAI_API_KEY; // read at call time; never logged or put in an error
  if (!apiKey) throw new Error("XAI_API_KEY is not set");

  const response = await fetch(XAI_RESPONSES_URL, {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: XAI_MODEL,
      input: [
        { role: "system", content: prompt.system },
        { role: "user", content: prompt.user },
      ],
      temperature: 0, // as repeatable as possible
      store: false, // ask xAI not to keep the document (docs do not confirm the effect)
      text: {
        format: { type: "json_schema", name: "extracted_fields", schema: OUTPUT_JSON_SCHEMA, strict: true },
      },
    }),
  });
  if (!response.ok) throw new Error(`xAI API returned HTTP ${response.status}`);

  const body = xaiResponseSchema.parse(await response.json());
  if (body.status !== "completed") throw new Error(`xAI response status: ${body.status}`);

  const text = body.output
    .filter((item) => item.type === "message")
    .flatMap((item) => item.content ?? [])
    .find((part) => part.type === "output_text")?.text;
  if (text === undefined) throw new Error("xAI response had no output_text");
  return text;
};

// ---------- Mock model (LLM_MODE=mock): SIMULATED, no network ----------

/**
 * Text that appears in exactly one sample PDF -> that sample's file name.
 * The mock "recognises" a sample by it and answers with the hand-written fields in samples/expected.json.
 */
const MOCK_SAMPLE_MARKERS: Record<string, string> = {
  "VRD-4417-2290": "01-valid-id.pdf",
  "NBE-008812": "02-valid-address.pdf",
  "Account: 55501234": "03-address-too-old.pdf",
  "NOVAK-871130-TB": "04-expired-id.pdf",
  "VRD-9901-3345": "05-name-initial.pdf",
  P7731904: "06-name-order.pdf",
  "ADS-2026-114502": "07-multipart-name.pdf",
  "COUNCIL TAX BILL 2026/27": "08-wrong-type.pdf",
  "SKYWIRE BROADBAND": "09-prompt-injection.pdf",
  "GREENGATE LETTINGS": "10-ambiguous.pdf",
};

/** What the mock returns for a document it does not recognise: nothing read, so R5 gives NEEDS_REVIEW. */
const MOCK_UNREADABLE = { documentType: null, fullName: null, address: null, issueDate: null, expiryDate: null };

const EXPECTED_FILE = new URL("../../../samples/expected.json", import.meta.url);
let expectedByFile: Map<string, unknown> | undefined; // loaded on first use, then cached

function loadExpected(): Map<string, unknown> {
  if (!expectedByFile) {
    const data = JSON.parse(readFileSync(EXPECTED_FILE, "utf8")) as { samples: { file: string; expected: unknown }[] };
    expectedByFile = new Map(data.samples.map((sample) => [sample.file, sample.expected]));
  }
  return expectedByFile;
}

/**
 * Answers like a model would, as JSON text, so the answer takes the same parse + zod path as live output.
 * The document text is read from the prompt's <document> block, the same text a real model sees.
 */
export const callMock: CallModel = async (prompt) => {
  const marker = Object.keys(MOCK_SAMPLE_MARKERS).find((m) => prompt.user.includes(m));
  const answer = marker ? loadExpected().get(MOCK_SAMPLE_MARKERS[marker]) : MOCK_UNREADABLE;
  return JSON.stringify(answer ?? MOCK_UNREADABLE);
};

// ---------- The function the API uses (signature from contracts.ts) ----------

/** Uses the live model only when LLM_MODE=live; anything else is the safe, offline mock. */
export const extractFields: ExtractFields = (documentText, slot) => {
  const callModel = process.env.LLM_MODE === "live" ? callXai : callMock;
  return createExtractFields({ callModel })(documentText, slot);
};
