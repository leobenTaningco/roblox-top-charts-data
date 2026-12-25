import { notFound } from "next/navigation";
import { CHART_CATEGORIES } from "@/lib/types";

export default function ChartCategoryLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: { category: string };
}) {
  if (!(CHART_CATEGORIES as readonly string[]).includes(params.category)) {
    notFound();
  }

  return children;
}
