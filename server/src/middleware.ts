/**
 * Security-related middleware: simulated role check, CORS for the React app,
 * and a safe error handler.
 */
import type { NextFunction, Request, Response } from "express";
import multer from "multer";

/**
 * SIMULATED access control (decision 23): the UI's role switch sends `X-Role`.
 * Real authentication (OAuth 2.0 / OpenID Connect) is out of scope for the prototype.
 */
export function requireReviewer(req: Request, res: Response, next: NextFunction) {
  if (req.get("X-Role") !== "reviewer") {
    res.status(403).json({ error: "Reviewer role required" });
    return;
  }
  next();
}

/** Allows only the configured web origin (the React dev server) to call the API. */
export function cors(allowedOrigin: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.get("Origin") === allowedOrigin) {
      res.set("Access-Control-Allow-Origin", allowedOrigin);
      res.set("Vary", "Origin");
      res.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.set("Access-Control-Allow-Headers", "Content-Type, X-Role");
    }
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
    next();
  };
}

/**
 * Last-resort error handler. Clients get a short message, never a stack trace
 * or internal details; the full error is logged server-side only.
 */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      res.status(413).json({ error: "File is too large (maximum 5 MB)" });
      return;
    }
    res.status(400).json({ error: "Invalid upload" });
    return;
  }
  // Malformed JSON body from express.json()
  if (err instanceof SyntaxError) {
    res.status(400).json({ error: "Request body is not valid JSON" });
    return;
  }
  console.error(err instanceof Error ? err.message : "Unknown error");
  res.status(500).json({ error: "Internal error" });
}
