import { hubMetadata, LocalHub } from "@/app/local-guides/view";

export const dynamic = "force-dynamic";
export const generateMetadata = () => hubMetadata("de");
export default function Page() {
  return <LocalHub lang="de" />;
}
