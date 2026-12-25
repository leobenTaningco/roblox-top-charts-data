import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";

const { notFound } = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("next/navigation", () => ({ notFound }));

import ChartCategoryLayout from "./layout";

describe("ChartCategoryLayout", () => {
  it.each(["top-trending", "up-and-coming", "top-playing-now", "top-earning"])(
    "allows the %s chart",
    (category) => {
      const children = createElement("div", null, "Chart");
      expect(ChartCategoryLayout({ children, params: { category } })).toBe(children);
    },
  );

  it("uses Next.js not-found handling for unsupported chart categories", () => {
    expect(() =>
      ChartCategoryLayout({
        children: createElement("div", null, "Chart"),
        params: { category: "unknown" },
      }),
    ).toThrow("NEXT_NOT_FOUND");
    expect(notFound).toHaveBeenCalledOnce();
  });
});
