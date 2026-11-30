import { describe, expect, it } from "vitest";
import type { ExtractedFields } from "../../src/contracts.js";
import { compareFields } from "../../src/ai/evaluate.js";

const expected: ExtractedFields = {
  documentType: "identity_document",
  fullName: "NGUYEN THI MINH ANH",
  address: null,
  issueDate: "2022-05-10",
  expiryDate: "2032-05-09",
};

describe("compareFields", () => {
  it("treats names that differ only in case or spacing as correct", () => {
    const fields = { ...expected, fullName: "Nguyen  Thi Minh Anh" };
    expect(compareFields(expected, { ok: true, fields })).toEqual([]);
  });

  it("reports a reordered name, a wrong date and an invented value", () => {
    const fields = { ...expected, fullName: "THI MINH ANH NGUYEN", issueDate: "2022-10-05", address: "Somewhere" };
    expect(compareFields(expected, { ok: true, fields })).toEqual([
      'fullName: expected "NGUYEN THI MINH ANH", got "THI MINH ANH NGUYEN"',
      'address: expected null, got "Somewhere"',
      'issueDate: expected "2022-05-10", got "2022-10-05"',
    ]);
  });

  it("counts every field as wrong when extraction failed", () => {
    expect(compareFields(expected, { ok: false, reason: "TIMEOUT" })).toHaveLength(5);
  });
});
