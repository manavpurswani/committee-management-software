import type { Metadata } from "next";
import { ChairConsole } from "@/components/floor/chair-console";
import { DelegateFloor } from "@/components/floor/delegate-floor";
import { loadFloor } from "@/lib/floor/load";

export const metadata: Metadata = { title: "Committee · Dais", robots: { index: false } };

export default async function CommitteeFloorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadFloor(id);
  return data.role === "chair" ? <ChairConsole data={data} /> : <DelegateFloor data={data} />;
}
