import { describe, it, expect } from "vitest";
import { isValidIsoDate, subtractMonths, isIssuedWithinMonths, isExpiredOn } from "../../src/rules/dates.js";

// Fixed submission date used across the design's test scenarios.
const SUBMITTED = "2026-12-01";

describe("isValidIsoDate", () => {
  it("accepts real dates, including 29 Feb in a leap year", () => {
    expect(isValidIsoDate("2026-12-01")).toBe(true);
    expect(isValidIsoDate("2028-02-29")).toBe(true);
  });

  it("rejects impossible dates and other formats", () => {
    expect(isValidIsoDate("2026-02-29")).toBe(false); // 2026 is not a leap year
    expect(isValidIsoDate("2026-13-01")).toBe(false);
    expect(isValidIsoDate("2026-04-31")).toBe(false);
    expect(isValidIsoDate("01/12/2026")).toBe(false);
    expect(isValidIsoDate("2026-1-5")).toBe(false);
    expect(isValidIsoDate("")).toBe(false);
  });
});

describe("subtractMonths", () => {
  it("subtracts within the same year", () => {
    expect(subtractMonths("2026-12-01", 3)).toBe("2026-09-01");
  });

  it("rolls back into the previous year", () => {
    expect(subtractMonths("2026-02-15", 3)).toBe("2025-11-15");
  });

  it("clamps to the last day when the day does not exist", () => {
    expect(subtractMonths("2026-05-31", 3)).toBe("2026-02-28");
    expect(subtractMonths("2028-05-31", 3)).toBe("2028-02-29"); // leap year
  });
});

describe("isIssuedWithinMonths (R2, inclusive boundary)", () => {
  it("TS-01: recent document is within 3 months", () => {
    expect(isIssuedWithinMonths("2026-10-15", SUBMITTED, 3)).toBe(true);
  });

  it("TS-02: issued exactly 3 months before is within (inclusive)", () => {
    expect(isIssuedWithinMonths("2026-09-01", SUBMITTED, 3)).toBe(true);
  });

  it("TS-03: issued 3 months + 1 day before is too old", () => {
    expect(isIssuedWithinMonths("2026-08-31", SUBMITTED, 3)).toBe(false);
  });
});

describe("isExpiredOn (R3)", () => {
  it("TS-04: expiring on the submission date is NOT expired", () => {
    expect(isExpiredOn("2026-12-01", SUBMITTED)).toBe(false);
  });

  it("TS-05: expired the day before is expired", () => {
    expect(isExpiredOn("2026-11-30", SUBMITTED)).toBe(true);
  });

  it("far-future expiry is not expired", () => {
    expect(isExpiredOn("2029-06-30", SUBMITTED)).toBe(false);
  });
});
