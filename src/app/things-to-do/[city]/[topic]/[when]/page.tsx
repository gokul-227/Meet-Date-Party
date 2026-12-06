// /things-to-do/<city>/<topic>/<when>: a topic × timeframe hub ("Concerts in Berlin this weekend", "Free events in
// Paris today"). Indexed only with at least HUB_MIN_ITEMS events. See ../../../landing.tsx.
import type { Metadata } from "next";
import { LandingPage, landingMetadata } from "../../../landing";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ city: string; topic: string; when: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return landingMetadata(await params);
}
export default async function Page({ params }: Props) {
  return <LandingPage params={await params} />;
}
