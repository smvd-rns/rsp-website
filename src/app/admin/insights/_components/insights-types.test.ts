import { describe, expect, it } from "vitest";
import {
  calculatePercentage,
  formatShortDay,
  formatVisitTimestamp,
} from "./insights-types";

describe("insights-types helpers", () => {
  it("calculates percentages safely including zero total", () => {
    expect(calculatePercentage(0, 0)).toBe(0);
    expect(calculatePercentage(5, 0)).toBe(0);
    expect(calculatePercentage(1532, 2486)).toBe(62);
    expect(calculatePercentage(787, 2486)).toBe(32);
  });

  it("formats short day strings and handles invalid input", () => {
    const formatted = formatShortDay("2026-12-06");
    expect(formatted).toContain("06");
    expect(formatShortDay("not-a-date")).toBe("not-a-date");
  });

  it("formats visit timestamps and handles invalid input", () => {
    expect(formatVisitTimestamp("invalid-timestamp")).toBe("—");
    const valid = formatVisitTimestamp("2026-12-06T06:46:25.000Z");
    expect(valid).not.toBe("—");
    expect(valid.length).toBeGreaterThan(0);
  });
});
