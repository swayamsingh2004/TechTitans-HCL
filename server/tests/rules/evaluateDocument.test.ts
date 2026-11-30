import { describe, it, expect } from "vitest";
import { evaluateDocument, type FormDetails } from "../../src/rules/evaluateDocument.js";
import type { ExtractedFields, ExtractionResult } from "../../src/contracts.js";

// Synthetic applicant and fixed submission date (see docs/02-design.md test scenarios).
const SUBMITTED = "2026-12-01";
const FORM: FormDetails = { fullName: "Priya Sharma", address: "12 Park Street, Pune" };

const validId: ExtractedFields = {
  documentType: "identity_document",
  fullName: "Priya Sharma",
  address: null,
  issueDate: "2022-01-10",
  expiryDate: "2029-06-30",
};

const validAddress: ExtractedFields = {
  documentType: "proof_of_address",
  fullName: "Priya Sharma",
  address: "12 Park Street, Pune",
  issueDate: "2026-10-15",
  expiryDate: null,
};

const ok = (fields: ExtractedFields): ExtractionResult => ({ ok: true, fields });

describe("evaluateDocument — expected path", () => {
  it("TS-01: valid identity document passes", () => {
    expect(evaluateDocument("identity", ok(validId), FORM, SUBMITTED)).toEqual({ result: "PASS", reasons: [] });
  });

  it("TS-01: valid proof of address passes", () => {
    expect(evaluateDocument("address", ok(validAddress), FORM, SUBMITTED)).toEqual({ result: "PASS", reasons: [] });
  });

  it("TS-02: proof of address issued exactly 3 months before passes", () => {
    const r = evaluateDocument("address", ok({ ...validAddress, issueDate: "2026-09-01" }), FORM, SUBMITTED);
    expect(r.result).toBe("PASS");
  });

  it("TS-04: ID expiring on the submission date passes", () => {
    const r = evaluateDocument("identity", ok({ ...validId, expiryDate: "2026-12-01" }), FORM, SUBMITTED);
    expect(r.result).toBe("PASS");
  });

  it("TS-06: name differing only in case/spacing passes", () => {
    const r = evaluateDocument("identity", ok({ ...validId, fullName: "PRIYA  SHARMA" }), FORM, SUBMITTED);
    expect(r.result).toBe("PASS");
  });
});

describe("evaluateDocument — customer can fix (FIX_NEEDED)", () => {
  it("TS-03: proof of address 3 months + 1 day old -> R2", () => {
    const r = evaluateDocument("address", ok({ ...validAddress, issueDate: "2026-08-31" }), FORM, SUBMITTED);
    expect(r.result).toBe("FIX_NEEDED");
    expect(r.reasons[0].rule).toBe("R2");
  });

  it("TS-05: ID expired the day before -> R3", () => {
    const r = evaluateDocument("identity", ok({ ...validId, expiryDate: "2026-11-30" }), FORM, SUBMITTED);
    expect(r.result).toBe("FIX_NEEDED");
    expect(r.reasons[0].rule).toBe("R3");
  });

  it("NT-09: proof of address uploaded in the identity slot -> R1 (even though it has no expiry date)", () => {
    // Realistic: an address proof has no expiry date. R1 must win over the identity-slot
    // completeness check, so the customer hears "wrong document", not "could not read".
    const r = evaluateDocument("identity", ok(validAddress), FORM, SUBMITTED);
    expect(r.result).toBe("FIX_NEEDED");
    expect(r.reasons[0].rule).toBe("R1");
  });

  it("identity document uploaded in the address slot -> R1", () => {
    const r = evaluateDocument("address", ok(validId), FORM, SUBMITTED);
    expect(r.result).toBe("FIX_NEEDED");
    expect(r.reasons[0].rule).toBe("R1");
  });

  it("no document type at all -> R5 (cannot tell what it is)", () => {
    const r = evaluateDocument("identity", ok({ ...validId, documentType: null }), FORM, SUBMITTED);
    expect(r.result).toBe("NEEDS_REVIEW");
    expect(r.reasons[0].rule).toBe("R5");
  });

  it("document type 'other' -> R1", () => {
    const r = evaluateDocument("address", ok({ ...validAddress, documentType: "other" }), FORM, SUBMITTED);
    expect(r.result).toBe("FIX_NEEDED");
    expect(r.reasons[0].rule).toBe("R1");
  });

  it("wrong type is reported before dates (R1 before R2)", () => {
    const r = evaluateDocument("address", ok({ ...validAddress, documentType: "other", issueDate: "2020-01-01" }), FORM, SUBMITTED);
    expect(r.reasons[0].rule).toBe("R1");
  });
});

describe("evaluateDocument — a human decides (NEEDS_REVIEW)", () => {
  it("TS-07: name with an initial -> R4", () => {
    const r = evaluateDocument("identity", ok({ ...validId, fullName: "P. Sharma" }), FORM, SUBMITTED);
    expect(r.result).toBe("NEEDS_REVIEW");
    expect(r.reasons[0].rule).toBe("R4");
  });

  it("address differs from the form -> R4", () => {
    const r = evaluateDocument("address", ok({ ...validAddress, address: "40 Lake Road, Pune" }), FORM, SUBMITTED);
    expect(r.result).toBe("NEEDS_REVIEW");
    expect(r.reasons[0].rule).toBe("R4");
  });

  it("name AND address differ -> both R4 reasons listed", () => {
    const r = evaluateDocument("address", ok({ ...validAddress, fullName: "Anita Rao", address: "40 Lake Road" }), FORM, SUBMITTED);
    expect(r.result).toBe("NEEDS_REVIEW");
    expect(r.reasons).toHaveLength(2);
  });

  it("NT-13: AI invents a different name -> R4, never PASS", () => {
    const r = evaluateDocument("identity", ok({ ...validId, fullName: "John Doe" }), FORM, SUBMITTED);
    expect(r.result).toBe("NEEDS_REVIEW");
  });

  it.each(["TIMEOUT", "INVALID_OUTPUT", "NO_TEXT", "PROVIDER_ERROR"] as const)(
    "NT-10/12, NT-08: AI failure %s -> NEEDS_REVIEW (R5)",
    (reason) => {
      const r = evaluateDocument("identity", { ok: false, reason }, FORM, SUBMITTED);
      expect(r.result).toBe("NEEDS_REVIEW");
      expect(r.reasons[0].rule).toBe("R5");
    },
  );

  it("missing required field (no expiry date on ID) -> R5", () => {
    const r = evaluateDocument("identity", ok({ ...validId, expiryDate: null }), FORM, SUBMITTED);
    expect(r.result).toBe("NEEDS_REVIEW");
    expect(r.reasons[0].rule).toBe("R5");
  });

  it("missing name -> R5", () => {
    const r = evaluateDocument("address", ok({ ...validAddress, fullName: null }), FORM, SUBMITTED);
    expect(r.reasons[0].rule).toBe("R5");
  });

  it("impossible date from the AI (2026-02-30) -> R5, date rules never run", () => {
    const r = evaluateDocument("address", ok({ ...validAddress, issueDate: "2026-02-30" }), FORM, SUBMITTED);
    expect(r.result).toBe("NEEDS_REVIEW");
    expect(r.reasons[0].rule).toBe("R5");
  });

  it("wrongly formatted date from the AI (15/10/2026) -> R5", () => {
    const r = evaluateDocument("address", ok({ ...validAddress, issueDate: "15/10/2026" }), FORM, SUBMITTED);
    expect(r.reasons[0].rule).toBe("R5");
  });

  it("issue date in the future -> R5 (pending squad confirmation)", () => {
    const r = evaluateDocument("address", ok({ ...validAddress, issueDate: "2027-01-15" }), FORM, SUBMITTED);
    expect(r.result).toBe("NEEDS_REVIEW");
    expect(r.reasons[0].rule).toBe("R5");
  });
});

describe("evaluateDocument — prompt injection cannot force a PASS", () => {
  it("NT-14: injected doc that makes the AI claim it is valid but with a mismatched name -> not PASS", () => {
    // Even if injected text fools the AI into returning a 'perfect' looking type and dates,
    // the rules still compare against the form the customer typed.
    const r = evaluateDocument("identity", ok({ ...validId, fullName: "Attacker Name" }), FORM, SUBMITTED);
    expect(r.result).not.toBe("PASS");
  });
});
