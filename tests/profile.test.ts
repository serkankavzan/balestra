import { describe, expect, it } from "vitest";
import { isoDay, todayTR, weekStart } from "@/lib/profile";

describe("profile dates", () => {
  it("uses Turkey date near midnight", () => {
    expect(todayTR(new Date("2026-12-08T22:30:00Z")).toISOString()).toBe("2026-12-09T00:00:00.000Z");
  });
  it("monday-based weeks", () => {
    const tue = new Date("2026-12-08T00:00:00Z");
    expect(isoDay(tue)).toBe(2);
    expect(weekStart(tue).toISOString().slice(0, 10)).toBe("2026-12-07");
    expect(isoDay(new Date("2026-12-13T00:00:00Z"))).toBe(7);
  });
});
