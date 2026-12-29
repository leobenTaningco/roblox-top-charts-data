import { describe, expect, it } from "vitest";
import { formatCount, formatGenreAxisDate, formatUtcDateTime, truncateLabel } from "./format";

describe("formatGenreAxisDate", () => {
  const timestamp = Date.parse("2026-03-01T04:05:00Z");

  it("shows date and time for the three-hour window", () => {
    expect(formatGenreAxisDate(timestamp, "3h")).toBe("Mar 01 04:05");
  });

  it("shows date and time for the daily window", () => {
    expect(formatGenreAxisDate(timestamp, "1d")).toBe("Mar 01 04:05");
  });

  it("shows date and hour for the three-day window", () => {
    expect(formatGenreAxisDate(timestamp, "3d")).toBe("Mar 1 04:05");
  });

  it("shows weekday and date for the weekly window", () => {
    expect(formatGenreAxisDate(timestamp, "1w")).toBe("Sun, Mar 1 04:05");
  });

  it("distinguishes multiple weekly scrape passes on the same day", () => {
    expect(formatGenreAxisDate(Date.parse("2026-03-01T04:05:00Z"), "1w")).not.toBe(
      formatGenreAxisDate(Date.parse("2026-03-01T07:05:00Z"), "1w"),
    );
  });

  it("shows date and time for the monthly window", () => {
    expect(formatGenreAxisDate(timestamp, "1mo")).toBe("Mar 01 04:05");
  });
});

describe("truncateLabel", () => {
  it("preserves short labels", () => {
    expect(truncateLabel("Action", 8)).toBe("Action");
  });

  it("truncates long labels without splitting the visible text awkwardly", () => {
    expect(truncateLabel("Survival, Simulation", 12)).toBe("Survival, S…");
  });
});

describe("formatUtcDateTime", () => {
  it("shows a full UTC timestamp including its observed seconds", () => {
    expect(formatUtcDateTime("2026-12-27T12:00:05.577Z")).toBe("2026-12-27 12:00:05.577 UTC");
  });
});

describe("formatCount", () => {
  it("keeps large counts exact and groups their digits", () => {
    expect(formatCount(1_234_567_890)).toBe("1,234,567,890");
  });
});
