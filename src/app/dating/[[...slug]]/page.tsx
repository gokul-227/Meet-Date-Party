import { viewer, publicUser } from "@/lib/security";
import { redirect } from "next/navigation";
import { loginRedirect } from "@/lib/login-redirect";
import DatingEntry from "@/components/dating/entry";
export const dynamic = "force-dynamic";
export default async function DatingPage({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}) {
  const user = await viewer();
  if (!user) {
    const slug = (await params).slug ?? [];
    redirect(loginRedirect("/dating" + (slug.length ? "/" + slug.map(encodeURIComponent).join("/") : "")));
  }
  return <DatingEntry socialUser={publicUser(user)} />;
}
