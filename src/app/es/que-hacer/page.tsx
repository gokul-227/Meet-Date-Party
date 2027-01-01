import { hubMetadata, LocalHub } from "@/app/local-guides/view";

export const dynamic = "force-dynamic";
export const generateMetadata = () => hubMetadata("es");
export default function Page() {
  return <LocalHub lang="es" />;
}
