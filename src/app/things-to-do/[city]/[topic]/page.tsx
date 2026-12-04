// /things-to-do/<city>/<topic>: one topic (concerts, nightlife, comedy …) or "tonight". See ../../landing.tsx.
import type { Metadata } from "next";
import { LandingPage, landingMetadata } from "../../landing";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ city: string; topic: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return landingMetadata(await params);
}
export default async function Page({ params }: Props) {
  return <LandingPage params={await params} />;
}
