"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { CHART_CATEGORIES, CATEGORY_LABELS, type ChartCategory } from "@/lib/types";
import { FreshnessIndicator } from "@/components/FreshnessIndicator";
import { searchGames } from "@/lib/queries";
import { gameSearchHref, normalizeGameSearchQuery, type GameSearchResult } from "@/lib/game-search";

const NAV_ITEMS = [
  { href: "/", label: "Overview" },
  { href: "/genres", label: "Genres" },
  { href: "/opportunities", label: "Opportunities" },
  { href: "/growth", label: "Growth" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const [chartsOpen, setChartsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<GameSearchResult[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [activeSearchIndex, setActiveSearchIndex] = useState(-1);
  const searchRef = useRef<HTMLDivElement>(null);
  const chartsRef = useRef<HTMLDivElement>(null);

  // Close open menus when navigating.
  useEffect(() => {
    setChartsOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    const query = normalizeGameSearchQuery(searchQuery);
    setSearchResults([]);
    setActiveSearchIndex(-1);
    setSearchError(false);
    if (query.length < 2) {
      setSearchLoading(false);
      setSearchOpen(false);
      return;
    }

    setSearchOpen(true);
    setSearchLoading(true);
    let cancelled = false;
    const timer = window.setTimeout(() => {
      searchGames(query)
        .then((results) => {
          if (!cancelled) setSearchResults(results);
        })
        .catch((error: unknown) => {
          if (!cancelled) {
            console.error("Could not search games.", error);
            setSearchError(true);
          }
        })
        .finally(() => {
          if (!cancelled) setSearchLoading(false);
        });
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery]);

  useEffect(() => {
    function dismissOutsideSearch(event: PointerEvent) {
      if (event.target instanceof Node && !searchRef.current?.contains(event.target)) {
        setSearchOpen(false);
      }
      if (event.target instanceof Node && !chartsRef.current?.contains(event.target)) {
        setChartsOpen(false);
      }
    }
    function dismissChartsOnEscape(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") setChartsOpen(false);
    }
    document.addEventListener("pointerdown", dismissOutsideSearch);
    document.addEventListener("keydown", dismissChartsOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutsideSearch);
      document.removeEventListener("keydown", dismissChartsOnEscape);
    };
  }, []);

  function navigateToGame(game: GameSearchResult) {
    setSearchOpen(false);
    router.push(gameSearchHref(game.universe_id));
  }

  function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      setSearchOpen(false);
      setActiveSearchIndex(-1);
    } else if (event.key === "ArrowDown" && searchResults.length > 0) {
      event.preventDefault();
      setSearchOpen(true);
      setActiveSearchIndex((index) => (index + 1) % searchResults.length);
    } else if (event.key === "ArrowUp" && searchResults.length > 0) {
      event.preventDefault();
      setSearchOpen(true);
      setActiveSearchIndex((index) =>
        index <= 0 ? searchResults.length - 1 : index - 1,
      );
    } else if (event.key === "Enter" && searchOpen && searchResults.length > 0) {
      event.preventDefault();
      navigateToGame(searchResults[activeSearchIndex] ?? searchResults[0]);
    }
  }

  return (
    <header className="border-b-hairline border-rule-strong bg-paper">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-3 px-4 py-3 sm:px-6 md:flex-nowrap md:gap-6">
        {/* Wordmark */}
        <Link href="/" className="flex items-baseline gap-2 no-underline">
          <span className="font-mono text-sm font-semibold uppercase tracking-widest text-ink">
            ROBLOX
          </span>
          <span className="font-mono text-sm font-semibold uppercase tracking-widest text-accent">
            Analytics
          </span>
        </Link>

        {/* Primary nav */}
        <nav
          aria-label="Primary"
          className="order-3 flex w-full items-center gap-1 overflow-x-auto text-data md:order-none md:w-auto md:overflow-visible"
        >
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`border-hairline px-3 py-1.5 no-underline transition-colors hover:bg-paper-deep ${
                  active
                    ? "border-accent font-semibold text-ink"
                    : "border-transparent text-ink-soft"
                }`}
              >
                {item.label}
              </Link>
            );
          })}

          {/* Charts menu */}
          <div className="relative" ref={chartsRef}>
            <button
              type="button"
              aria-expanded={chartsOpen}
              aria-haspopup="menu"
              onClick={() => setChartsOpen((v) => !v)}
              className={`border-hairline px-3 py-1.5 transition-colors hover:bg-paper-deep ${
                pathname.startsWith("/charts")
                  ? "border-accent font-semibold text-ink"
                  : "border-transparent text-ink-soft"
              }`}
            >
              Charts <span aria-hidden>▾</span>
            </button>
            {chartsOpen && (
              <div
                role="menu"
                className="absolute left-0 top-full z-20 mt-1 w-52 border-hairline border-rule-strong bg-paper py-1"
              >
                {CHART_CATEGORIES.map((category) => (
                  <ChartMenuItem
                    key={category}
                    category={category}
                    active={pathname === `/charts/${category}`}
                  />
                ))}
              </div>
            )}
          </div>
        </nav>

        <div className="ml-auto flex w-full flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-end md:w-auto">
          <div className="relative w-full sm:w-auto" ref={searchRef}>
            <label className="flex items-center gap-2">
              <span className="sr-only">Search games by name</span>
              <input
                type="search"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={searchOpen}
                aria-controls="game-search-results"
                aria-activedescendant={
                  activeSearchIndex >= 0
                    ? `game-search-result-${activeSearchIndex}`
                    : undefined
                }
                autoComplete="off"
                maxLength={80}
                placeholder="Search games…"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                onFocus={() => {
                  if (searchQuery.trim().length >= 2) setSearchOpen(true);
                }}
                onKeyDown={handleSearchKeyDown}
                className="w-full border-hairline border-rule-strong bg-ground px-2.5 py-1.5 font-mono text-data placeholder:text-ink-faint sm:w-48"
              />
            </label>
            {searchOpen && searchQuery.trim().length >= 2 && (
              <div
                id="game-search-results"
                role="listbox"
                aria-label="Game search results"
                className="absolute right-0 top-full z-30 mt-1 max-h-80 w-80 overflow-y-auto border-hairline border-rule-strong bg-paper py-1 shadow-xl"
              >
                {searchLoading ? (
                  <p role="status" className="px-3 py-2 text-data text-ink-faint">
                    Searching games…
                  </p>
                ) : searchError ? (
                  <p role="status" className="px-3 py-2 text-data text-loss">
                    Search is temporarily unavailable.
                  </p>
                ) : searchResults.length === 0 ? (
                  <p role="status" className="px-3 py-2 text-data text-ink-faint">
                    No games found.
                  </p>
                ) : (
                  searchResults.map((game, index) => (
                    <button
                      key={game.universe_id}
                      id={`game-search-result-${index}`}
                      type="button"
                      role="option"
                      aria-selected={activeSearchIndex === index}
                      onMouseEnter={() => setActiveSearchIndex(index)}
                      onClick={() => navigateToGame(game)}
                      className={`block w-full truncate px-3 py-2 text-left text-data transition-colors hover:bg-paper-deep ${
                        activeSearchIndex === index ? "bg-paper-deep text-ink" : "text-ink-soft"
                      }`}
                    >
                      {game.game_name}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
          <FreshnessIndicator />
        </div>
      </div>
    </header>
  );
}

function ChartMenuItem({ category, active }: { category: ChartCategory; active: boolean }) {
  return (
    <Link
      role="menuitem"
      href={`/charts/${category}`}
      className={`block px-4 py-2 no-underline transition-colors hover:bg-paper-deep ${
        active ? "font-semibold text-accent" : "text-ink-soft"
      }`}
    >
      {CATEGORY_LABELS[category]}
    </Link>
  );
}
