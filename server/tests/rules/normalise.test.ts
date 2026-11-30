import { describe, it, expect } from "vitest";
import { normalise, matchesAfterNormalising } from "../../src/rules/normalise.js";

describe("normalise", () => {
  it("lower-cases, collapses spaces and trims", () => {
    expect(normalise("  PRIYA   Sharma ")).toBe("priya sharma");
  });

  it("turns punctuation into spaces", () => {
    expect(normalise("12, Park Street.")).toBe("12 park street");
  });

  it("treats tabs and newlines as spaces", () => {
    expect(normalise("12 Park Street\nPune")).toBe("12 park street pune");
  });

  it("keeps accents (not stripped on purpose)", () => {
    expect(normalise("José")).toBe("josé");
  });
});

describe("matchesAfterNormalising (R4)", () => {
  it("TS-06: same name differing only in case and spacing matches", () => {
    expect(matchesAfterNormalising("Priya Sharma", "PRIYA  SHARMA")).toBe(true);
  });

  it("address differing only in punctuation matches", () => {
    expect(matchesAfterNormalising("12 Park Street, Pune", "12, Park Street Pune")).toBe(true);
  });

  it("TS-07: an initial does NOT match the full name", () => {
    expect(matchesAfterNormalising("Priya Sharma", "P. Sharma")).toBe(false);
  });

  it("different name order does NOT match (human decides)", () => {
    expect(matchesAfterNormalising("Priya Sharma", "Sharma Priya")).toBe(false);
  });

  it("accented vs unaccented does NOT match (human decides)", () => {
    expect(matchesAfterNormalising("José García", "Jose Garcia")).toBe(false);
  });

  it("empty values never match, even with each other", () => {
    expect(matchesAfterNormalising("", "")).toBe(false);
    expect(matchesAfterNormalising("  ", "...")).toBe(false);
  });
});
