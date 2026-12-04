import Experience from "@/components/experience";
import DiscoveryExperience from "@/components/discovery/router";
import AdminConsole from "@/components/admin/console";
import { viewer } from "@/lib/security";
import { db } from "@/lib/db";
import { redirect, notFound } from "next/navigation";
export const dynamic = "force-dynamic";
const publicRoutes = new Set([
  "/",
  "/about",
  "/creators",
  "/terms",
  "/privacy",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
]);
const subscriberRoutes = new Set([
  "/home",
  "/feed",
  "/explore",
  "/search",
  "/notifications",
  "/messages",
  "/subscriptions",
  "/bookmarks",
  "/settings",
]);
const creatorRoutes = new Set([
  "/creator/dashboard",
  "/creator/posts",
  "/creator/posts/new",
  "/creator/subscribers",
  "/creator/earnings",
  "/creator/analytics",
  "/creator/messages",
  "/creator/settings",
]);
const adminRoutes = new Set([
  "/admin",
  "/admin/users",
  "/admin/creators",
  "/admin/reports",
  "/admin/content",
  "/admin/transactions",
]);
// Discovery platform routes (ADR-004). Browsing is public (SEO); acting requires sign-in.
const discoveryPublic = new Set(["discover", "events", "nightlife", "venues", "communities", "organizers", "artists", "cities", "videos"]);
const discoveryPrivate = new Set(["go-together", "outings", "saved", "groups", "chats", "networking"]);
const privateLeaf = new Set(["new", "manage", "edit", "check-in"]);
// New administration modules (PART 9). Existing /admin, /admin/users ... stay on the legacy console.
const adminModules = new Set([
  "dating", "matches", "subscriptions", "events", "organizers", "venues", "nightlife", "communities", "sources",
  "imports", "duplicates", "moderation", "age", "payments", "payouts", "analytics", "seo", "geo", "categories",
  "config", "audit",
]);
export default async function Page({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}) {
  const segments = (await params).slug ?? [];
  const route = "/" + segments.join("/");
  if (segments[0] === "admin" && segments[1] && adminModules.has(segments[1])) {
    const user = await viewer();
    if (!user) redirect("/login");
    if (user.role !== "ADMIN") redirect("/home");
    return <AdminConsole route={route} />;
  }
  if (discoveryPublic.has(segments[0] ?? "") || discoveryPrivate.has(segments[0] ?? "")) {
    if (segments.length > 4) notFound();
    const needsUser = discoveryPrivate.has(segments[0]) || segments.some((s) => privateLeaf.has(s));
    if (needsUser && !(await viewer())) redirect("/login?next=" + encodeURIComponent(route));
    return <DiscoveryExperience route={route} />;
  }
  const isProtected =
    subscriberRoutes.has(route) ||
    creatorRoutes.has(route) ||
    adminRoutes.has(route);
  if (isProtected) {
    const user = await viewer();
    if (!user) redirect("/login");
    if (adminRoutes.has(route) && user.role !== "ADMIN") redirect("/home");
    if (
      creatorRoutes.has(route) &&
      route !== "/creator/settings" &&
      user.role !== "CREATOR" &&
      user.role !== "ADMIN"
    )
      redirect("/creator/settings");
  } else if (!publicRoutes.has(route)) {
    if (
      segments.length < 1 ||
      segments.length > 2 ||
      (segments.length === 2 && !["posts", "media"].includes(segments[1]))
    )
      notFound();
    const creator = await db.creatorProfile.findFirst({
      where: {
        user: {
          username: segments[0],
          suspended: false,
          role: { in: ["CREATOR", "ADMIN"] },
        },
      },
      select: { id: true },
    });
    if (!creator) notFound();
  }
  return <Experience route={route} />;
}
