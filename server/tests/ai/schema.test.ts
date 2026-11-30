import { describe, expect, it } from "vitest";
import { extractedFieldsSchema } from "../../src/ai/schema.js";

const valid = {
  documentType: "proof_of_address",
  fullName: "Priya Sharma",
  address: "12 Lakeview Road, Kothrud, Pune 411038",
  issueDate: "2026-10-15",
  expiryDate: null,
};

const accepts = (value: unknown) => extractedFieldsSchema.safeParse(value).success;

describe("extractedFieldsSchema", () => {
  it("accepts a complete, well-formed result", () => {
    expect(accepts(valid)).toBe(true);
  });

  it("accepts null for every field (nothing found)", () => {
    expect(
      accepts({ documentType: null, fullName: null, address: null, issueDate: null, expiryDate: null }),
    ).toBe(true);
  });

  it("rejects a missing field", () => {
    const { expiryDate, ...missing } = valid;
    expect(accepts(missing)).toBe(false);
  });

  it("rejects wrong types (NT-11)", () => {
    expect(accepts({ ...valid, issueDate: 12345 })).toBe(false);
    expect(accepts({ ...valid, fullName: ["Priya", "Sharma"] })).toBe(false);
  });

  it("rejects unexpected extra keys (NT-11, e.g. from prompt injection)", () => {
    expect(accepts({ ...valid, valid: true })).toBe(false);
  });

  it("rejects a document type outside the allowed list", () => {
    expect(accepts({ ...valid, documentType: "identity" })).toBe(false);
  });

  it("rejects dates that are not real YYYY-MM-DD dates", () => {
    expect(accepts({ ...valid, issueDate: "15/10/2026" })).toBe(false);
    expect(accepts({ ...valid, issueDate: "2026-02-30" })).toBe(false);
    expect(accepts({ ...valid, issueDate: "2026-10-15T00:00:00Z" })).toBe(false);
  });

  it("rejects empty strings (null must be used for 'not found')", () => {
    expect(accepts({ ...valid, fullName: "   " })).toBe(false);
  });
});
