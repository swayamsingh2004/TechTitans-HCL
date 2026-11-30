/**
 * The Express API: 5 endpoints (decision 16).
 *
 * Everything the app depends on is passed in (`AppDeps`), so tests can use an
 * in-memory database, a fake AI and a fixed clock — no network, no real dates.
 */
import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import multer from "multer";
import type { DocumentKind, DocumentToText, ExtractFields, ExtractionResult, Slot } from "./contracts.js";
import type { Db } from "./db.js";
import { cors, errorHandler, requireReviewer } from "./middleware.js";
import * as repo from "./repository.js";
import { applicationOutcome } from "./rules/applicationOutcome.js";
import { evaluateDocument } from "./rules/evaluateDocument.js";
import { createApplicationSchema, firstError, idSchema, reviewDecisionSchema, slotSchema } from "./validation.js";

export interface AppDeps {
  db: Db;
  /** Uploaded file -> plain text: PDF text layer, or OCR for images and scans (Tanishk's module). */
  documentToText: DocumentToText;
  /** Text -> fields (Tanishk's AI module). Must never throw, but we guard anyway. */
  extractFields: ExtractFields;
  /** The clock, injected so tests can fix "today". */
  now: () => Date;
  /** Origin of the React app allowed by CORS. */
  webOrigin?: string;
  /** ASSUMED: max uploads per minute per client (decision 24). */
  uploadsPerMinute?: number;
}

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // decision 22

/**
 * Detects the real file type from its first bytes ("magic numbers"), never from the
 * file name or the browser's claimed type, which are easy to fake (NT-05).
 */
export function detectKind(file: Buffer): DocumentKind | null {
  if (file.subarray(0, 5).equals(Buffer.from("%PDF-"))) return "pdf";
  if (file.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (file.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "jpeg";
  return null;
}

export function createApp(deps: AppDeps) {
  const { db } = deps;
  const app = express();

  app.use(helmet()); // security headers (decision 24)
  app.use(cors(deps.webOrigin ?? "http://localhost:5173"));
  app.use(express.json({ limit: "10kb" })); // JSON bodies are small; reject anything bigger

  const upload = multer({
    storage: multer.memoryStorage(), // in memory only: the PDF is never written to disk
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  });
  const uploadLimiter = rateLimit({ windowMs: 60_000, limit: deps.uploadsPerMinute ?? 30 });

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  // 1. Create an application from the form.
  app.post("/applications", (req, res) => {
    const parsed = createApplicationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: firstError(parsed.error) });
      return;
    }
    const id = repo.insertApplication(db, { ...parsed.data, createdAt: deps.now().toISOString() });
    res.status(201).json(repo.getApplicationView(db, id));
  });

  // 2. Upload one document (PDF, PNG or JPEG) for a slot: text (or OCR) -> AI fields -> rules -> save -> respond.
  app.post("/applications/:id/documents", uploadLimiter, upload.single("file"), async (req, res) => {
    const id = idSchema.safeParse(req.params.id);
    if (!id.success) {
      res.status(400).json({ error: "Invalid application id" });
      return;
    }
    const slot = slotSchema.safeParse(req.body?.slot);
    if (!slot.success) {
      res.status(400).json({ error: "slot must be 'identity' or 'address'" });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: "A PDF file is required (field name 'file')" });
      return;
    }
    // Check the real file content, not the name or the browser's claimed type (NT-05).
    const kind = detectKind(req.file.buffer);
    if (!kind) {
      res.status(400).json({ error: "Only PDF, PNG or JPEG files are accepted" });
      return;
    }
    const application = repo.getApplicationRow(db, id.data);
    if (!application) {
      res.status(404).json({ error: "Application not found" });
      return;
    }
    if (application.status === "APPROVED") {
      res.status(409).json({ error: "Application is already approved" });
      return;
    }

    const extraction = await extract(deps, req.file.buffer, kind, slot.data);
    const now = deps.now();
    const submissionDate = now.toISOString().slice(0, 10); // ASSUMED: "today" in UTC
    const form = { fullName: application.full_name, address: application.address };
    const evaluation = evaluateDocument(slot.data, extraction, form, submissionDate);

    repo.insertDocument(db, {
      applicationId: application.id,
      slot: slot.data,
      extracted: extraction.ok ? extraction.fields : null,
      result: evaluation.result,
      reasons: evaluation.reasons,
      uploadedAt: now.toISOString(),
    });

    // R6 on the latest result per slot.
    const latest = repo.latestDocuments(db, application.id);
    const status = applicationOutcome({ identity: latest.identity?.result, address: latest.address?.result });
    repo.setStatus(db, application.id, status);

    res.status(201).json(repo.getApplicationView(db, application.id));
  });

  // 3. Application status, documents and fix messages.
  app.get("/applications/:id", (req, res) => {
    const id = idSchema.safeParse(req.params.id);
    if (!id.success) {
      res.status(400).json({ error: "Invalid application id" });
      return;
    }
    const view = repo.getApplicationView(db, id.data);
    if (!view) {
      res.status(404).json({ error: "Application not found" });
      return;
    }
    res.json(view);
  });

  // 4. Review queue (reviewers only).
  app.get("/review-queue", requireReviewer, (_req, res) => {
    res.json(repo.listByStatus(db, "NEEDS_REVIEW"));
  });

  // 5. Human decision with a mandatory reason (reviewers only).
  app.post("/applications/:id/review", requireReviewer, (req, res) => {
    const id = idSchema.safeParse(req.params.id);
    if (!id.success) {
      res.status(400).json({ error: "Invalid application id" });
      return;
    }
    const body = reviewDecisionSchema.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: firstError(body.error) });
      return;
    }
    const application = repo.getApplicationRow(db, id.data);
    if (!application) {
      res.status(404).json({ error: "Application not found" });
      return;
    }
    if (application.status !== "NEEDS_REVIEW") {
      res.status(409).json({ error: "Application is not waiting for review" });
      return;
    }
    repo.insertReviewDecision(db, {
      applicationId: application.id,
      ...body.data,
      decidedAt: deps.now().toISOString(),
    });
    repo.setStatus(db, application.id, body.data.decision === "APPROVE" ? "APPROVED" : "NEW_DOCUMENT_REQUESTED");
    res.json(repo.getApplicationView(db, application.id));
  });

  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });
  app.use(errorHandler);

  return app;
}

/**
 * File -> text (or OCR) -> fields. Never throws: any failure becomes an ExtractionResult
 * with ok: false, which the rules turn into NEEDS_REVIEW (NT-07, NT-08).
 */
async function extract(deps: AppDeps, file: Buffer, kind: DocumentKind, slot: Slot): Promise<ExtractionResult> {
  let text: string;
  try {
    text = await deps.documentToText(file, kind);
  } catch {
    return { ok: false, reason: "NO_TEXT" }; // corrupt or unreadable file
  }
  if (text.trim() === "") return { ok: false, reason: "NO_TEXT" }; // nothing readable, even after OCR
  try {
    return await deps.extractFields(text, slot);
  } catch {
    return { ok: false, reason: "PROVIDER_ERROR" }; // defensive: the contract says it never throws
  }
}
