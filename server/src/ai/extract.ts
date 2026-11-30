import { readFileSync } from "node:fs";
import { z } from "zod";
import type { ExtractFields, ExtractionResult, Slot } from "../contracts.js";
import { buildPrompt, type Prompt } from "./prompt.js";
import { extractedFieldsSchema } from "./schema.js";

// Provider: Groq (decision 31, replaces Grok via xAI). Checked against console.groq.com/docs on 2026-11-30:
// OpenAI-compatible Chat Completions; this model is production and supports strict JSON Schema output.
export const LLM_API_URL = "https://api.groq.com/openai/v1/chat/completions";
export const LLM_MODEL = "openai/gpt-oss-120b";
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

// ---------- Live model: Groq Chat Completions ----------

const nullableString = { type: ["string", "null"] }; // Groq's documented form for "string or null"

/**
 * Asks Groq to return exactly our shape (strict mode: every key required, no extra keys).
 * No date `pattern`: Groq's docs do not list it as supported. zod checks the dates afterwards.
 */
export const OUTPUT_JSON_SCHEMA = {
  type: "object",
  properties: {
    documentType: {
      anyOf: [{ type: "string", enum: ["identity_document", "proof_of_address", "other"] }, { type: "null" }],
    },
    fullName: nullableString,
    address: nullableString,
    issueDate: nullableString,
    expiryDate: nullableString,
  },
  required: ["documentType", "fullName", "address", "issueDate", "expiryDate"],
  additionalProperties: false,
};

/** Only the parts of the Groq response we read; other keys are allowed and ignored. */
const chatResponseSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().nullable() }) })).min(1),
});

export const callGroq: CallModel = async (prompt, _slot, signal) => {
  // Holds the Groq key; the variable keeps its original name (decision 31). Never logged or put in an error.
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) throw new Error("XAI_API_KEY is not set");

  const response = await fetch(LLM_API_URL, {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: LLM_MODEL,
      messages: [
        { role: "system", content: prompt.system },
        { role: "user", content: prompt.user },
      ],
      temperature: 0, // as repeatable as possible
      response_format: {
        type: "json_schema",
        json_schema: { name: "extracted_fields", strict: true, schema: OUTPUT_JSON_SCHEMA },
      },
    }),
  });
  if (!response.ok) throw new Error(`LLM API returned HTTP ${response.status}`);

  const body = chatResponseSchema.parse(await response.json());
  const text = body.choices[0].message.content;
  if (text === null) throw new Error("LLM response had no content");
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
  const callModel = process.env.LLM_MODE === "live" ? callGroq : callMock;
  return createExtractFields({ callModel })(documentText, slot);
};
