import { beforeEach, describe, expect, it, vi } from "vitest";

const mockFrom = vi.hoisted(() => vi.fn());

vi.mock("./supabase", () => ({
  supabase: { from: mockFrom },
}));

import { searchGames } from "./queries";

describe("searchGames query guards", () => {
  beforeEach(() => {
    mockFrom.mockClear();
  });

  it("does not query Supabase for empty or too-short input", async () => {
    await expect(searchGames("")).resolves.toEqual([]);
    await expect(searchGames(" a ")).resolves.toEqual([]);
    expect(mockFrom).not.toHaveBeenCalled();
  });
});
