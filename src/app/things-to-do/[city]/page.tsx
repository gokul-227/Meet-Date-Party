// /things-to-do/<city>: what is on this week (Today, This weekend, Next 7 days). See ../landing.tsx.
import type { Metadata } from "next";
import { LandingPage, landingMetadata } from "../landing";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ city: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return landingMetadata(await params);
}
export default async function Page({ params }: Props) {
  return <LandingPage params={await params} />;
}
