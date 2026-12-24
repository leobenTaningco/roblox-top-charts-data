"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { CHART_CATEGORIES, CATEGORY_LABELS, type ChartCategory } from "@/lib/types";
import { FreshnessIndicator } from "@/components/FreshnessIndicator";

const NAV_ITEMS = [
  { href: "/", label: "Overview" },
  { href: "/genres", label: "Genres" },
  { href: "/data", label: "Data" },
  { href: "/growth", label: "Growth" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [chartsOpen, setChartsOpen] = useState(false);

  // Close the Charts menu on navigation.
  useEffect(() => {
    setChartsOpen(false);
  }, [pathname]);

  return (
    <header className="border-b-hairline border-rule-strong bg-paper">
      <div className="mx-auto flex max-w-[1400px] items-center gap-6 px-6 py-3">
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
        <nav aria-label="Primary" className="flex items-center gap-1 text-data">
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
          <div className="relative">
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

        <div className="ml-auto flex items-center gap-4">
          {/* Name search: routes to /games search flow in v1.1; visual affordance now. */}
          <label className="hidden items-center gap-2 md:flex">
            <span className="sr-only">Search games by name</span>
            <input
              type="search"
              placeholder="Search games…"
              className="w-48 border-hairline border-rule-strong bg-ground px-2.5 py-1.5 font-mono text-data placeholder:text-ink-faint"
            />
          </label>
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
