import { viewer, publicUser } from "@/lib/security";
import { redirect } from "next/navigation";
import DatingEntry from "@/components/dating/entry";
export const dynamic = "force-dynamic";
export default async function DatingPage() {
  const user = await viewer();
  if (!user) redirect("/login");
  return <DatingEntry socialUser={publicUser(user)} />;
}
