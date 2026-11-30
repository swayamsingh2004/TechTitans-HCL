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

// ---------- Mock model (LLM_MODE=mock): simulated, fixed answers, no network ----------

/** Fixed answers matching samples 01 and 02. Returned as JSON text so they take the same checking path. */
const MOCK_ANSWERS: Record<Slot, object> = {
  identity: {
    documentType: "identity_document",
    fullName: "Priya Sharma",
    address: null,
    issueDate: "2019-06-15",
    expiryDate: "2029-06-14",
  },
  address: {
    documentType: "proof_of_address",
    fullName: "Priya Sharma",
    address: "12 Lakeview Road, Kothrud, Pune 411038",
    issueDate: "2026-10-15",
    expiryDate: null,
  },
};

export const callMock: CallModel = async (_prompt, slot) => JSON.stringify(MOCK_ANSWERS[slot]);

// ---------- The function the API uses (signature from contracts.ts) ----------

/** Uses the live model only when LLM_MODE=live; anything else is the safe, offline mock. */
export const extractFields: ExtractFields = (documentText, slot) => {
  const callModel = process.env.LLM_MODE === "live" ? callXai : callMock;
  return createExtractFields({ callModel })(documentText, slot);
};
