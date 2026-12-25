import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";

const { notFound } = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("next/navigation", () => ({ notFound }));

import GameLayout from "./layout";

describe("GameLayout", () => {
  it("allows a positive safe integer universe ID", () => {
    const children = createElement("div", null, "Game");
    expect(GameLayout({ children, params: { universe_id: "123456" } })).toBe(children);
  });

  it.each(["abc", "1.5", "1e3", "0", "-1", "9007199254740992"])(
    "uses Next.js not-found handling for invalid game ID %s",
    (universe_id) => {
      expect(() =>
        GameLayout({ children: createElement("div", null, "Game"), params: { universe_id } }),
      ).toThrow("NEXT_NOT_FOUND");
      expect(notFound).toHaveBeenCalled();
      notFound.mockClear();
    },
  );
});
