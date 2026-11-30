import { describe, it, expect } from "vitest";
import { applicationOutcome } from "../../src/rules/applicationOutcome.js";

describe("applicationOutcome (R6)", () => {
  it("no documents yet -> AWAITING_DOCUMENTS", () => {
    expect(applicationOutcome({})).toBe("AWAITING_DOCUMENTS");
  });

  it("one document passed, one missing -> AWAITING_DOCUMENTS", () => {
    expect(applicationOutcome({ identity: "PASS" })).toBe("AWAITING_DOCUMENTS");
  });

  it("TS-01: both PASS -> DOCUMENTS_ACCEPTED", () => {
    expect(applicationOutcome({ identity: "PASS", address: "PASS" })).toBe("DOCUMENTS_ACCEPTED");
  });

  it("any FIX_NEEDED -> FIX_NEEDED", () => {
    expect(applicationOutcome({ identity: "FIX_NEEDED", address: "PASS" })).toBe("FIX_NEEDED");
  });

  it("only NEEDS_REVIEW left -> NEEDS_REVIEW", () => {
    expect(applicationOutcome({ identity: "PASS", address: "NEEDS_REVIEW" })).toBe("NEEDS_REVIEW");
  });

  it("TS-09: FIX_NEEDED + NEEDS_REVIEW -> customer fixes first (decision 18)", () => {
    expect(applicationOutcome({ identity: "FIX_NEEDED", address: "NEEDS_REVIEW" })).toBe("FIX_NEEDED");
  });

  it("FIX_NEEDED with a slot still missing -> FIX_NEEDED", () => {
    expect(applicationOutcome({ identity: "FIX_NEEDED" })).toBe("FIX_NEEDED");
  });

  it("NEEDS_REVIEW with a slot still missing -> waits for the upload before review", () => {
    expect(applicationOutcome({ identity: "NEEDS_REVIEW" })).toBe("AWAITING_DOCUMENTS");
  });

  it("TS-08: after a fix, the new PASS replaces the old FIX_NEEDED", () => {
    // The API passes only the LATEST result per slot.
    expect(applicationOutcome({ identity: "PASS", address: "PASS" })).toBe("DOCUMENTS_ACCEPTED");
  });
});
