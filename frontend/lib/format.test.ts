import { describe, expect, it } from "vitest";
import { formatGenreAxisDate } from "./format";

describe("formatGenreAxisDate", () => {
  const timestamp = Date.parse("2026-03-01T04:05:00Z");

  it("shows date and hour for the three-day window", () => {
    expect(formatGenreAxisDate(timestamp, "3d")).toBe("Mar 1 04:00");
  });

  it("shows weekday and date for the weekly window", () => {
    expect(formatGenreAxisDate(timestamp, "1w")).toBe("Sun, Mar 1");
  });

  it("shows a compact date for the monthly window", () => {
    expect(formatGenreAxisDate(timestamp, "1mo")).toBe("Mar 01");
  });
});
