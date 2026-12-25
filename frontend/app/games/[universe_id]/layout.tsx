import { notFound } from "next/navigation";

export default function GameLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: { universe_id: string };
}) {
  if (!/^\d+$/.test(params.universe_id)) {
    notFound();
  }

  const universeId = Number(params.universe_id);
  if (!Number.isSafeInteger(universeId) || universeId <= 0) {
    notFound();
  }

  return children;
}
