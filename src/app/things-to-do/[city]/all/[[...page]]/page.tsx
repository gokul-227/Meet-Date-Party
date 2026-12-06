// /things-to-do/<city>/all[/<n>]: every indexable upcoming event in the city, paginated. See ../../../archive.tsx.
import type { Metadata } from "next";
import { ArchivePage, archiveMetadata } from "../../../archive";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ city: string; page?: string[] }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return archiveMetadata(await params);
}
export default async function Page({ params }: Props) {
  return <ArchivePage params={await params} />;
}
