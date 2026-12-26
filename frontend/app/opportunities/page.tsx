import type { Metadata } from "next";
import { GenreOpportunityMatrix } from "@/components/GenreOpportunityMatrix";

export const metadata: Metadata = {
  title: "Genre Opportunities",
  description:
    "Compare tracked-game counts, concurrent players, median game size, and relative genre growth.",
};

export default function OpportunitiesPage() {
  return (
    <div className="mx-auto max-w-[1400px] space-y-5 px-6 py-8">
      <header>
        <h1 className="text-2xl font-semibold uppercase tracking-wide text-ink">
          Genre Opportunity Matrix
        </h1>
        <p className="mt-2 max-w-4xl text-data leading-relaxed text-ink-faint">
          Explore how tracked genre size and concurrent players relate. This view describes the
          archived chart sample; it does not rank or predict commercial opportunity.
        </p>
      </header>
      <GenreOpportunityMatrix />
    </div>
  );
}
