/**
 * zod schemas for everything that comes in over HTTP. Invalid input -> 400.
 * Length limits stop oversized input; .trim() stops "   " passing as a value.
 */
import { z } from "zod";
import { isValidIsoDate } from "./rules/dates.js";

const isoDate = z.string().refine(isValidIsoDate, { message: "must be a real date in YYYY-MM-DD format" });

export const createApplicationSchema = z.object({
  fullName: z.string().trim().min(1, "fullName is required").max(200),
  address: z.string().trim().min(1, "address is required").max(500),
  dateOfBirth: isoDate,
});

export const slotSchema = z.enum(["identity", "address"]);

/** Route ids must be positive whole numbers ("abc", "-1", "1.5" -> 400). */
export const idSchema = z.coerce.number().int().positive();

export const reviewDecisionSchema = z.object({
  decision: z.enum(["APPROVE", "REQUEST_NEW_DOCUMENT"]),
  reason: z.string().trim().min(1, "reason is required").max(1000),
  reviewerName: z.string().trim().min(1, "reviewerName is required").max(200),
});

/** First zod issue as a short, safe message for the client. */
export function firstError(error: z.ZodError): string {
  const issue = error.issues[0];
  const field = issue.path.join(".");
  return field ? `${field}: ${issue.message}` : issue.message;
}
