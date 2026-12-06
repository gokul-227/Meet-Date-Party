// /things-to-do/<city>/<topic>/all[/<n>]: every indexable upcoming event of a topic in the city, paginated.
import type { Metadata } from "next";
import { ArchivePage, archiveMetadata } from "../../../../archive";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ city: string; topic: string; page?: string[] }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return archiveMetadata(await params);
}
export default async function Page({ params }: Props) {
  return <ArchivePage params={await params} />;
}
