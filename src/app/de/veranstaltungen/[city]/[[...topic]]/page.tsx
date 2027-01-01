import { LocalGuide, localMetadata, type LocalParams } from "@/app/local-guides/view";

export const dynamic = "force-dynamic";
type Props = { params: Promise<LocalParams> };
export const generateMetadata = async ({ params }: Props) => localMetadata("de", await params);
export default async function Page({ params }: Props) {
  return <LocalGuide lang="de" params={await params} />;
}
