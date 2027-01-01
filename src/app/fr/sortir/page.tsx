import { hubMetadata, LocalHub } from "@/app/local-guides/view";

export const dynamic = "force-dynamic";
export const generateMetadata = () => hubMetadata("fr");
export default function Page() {
  return <LocalHub lang="fr" />;
}
