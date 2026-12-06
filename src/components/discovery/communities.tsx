"use client";
// Communities, groups and professional networking pages.
import { BriefcaseBusiness, Compass, MessagesSquare, UsersRound } from "lucide-react";
import { COMMUNITY_CATEGORIES } from "@/lib/discovery/taxonomy";
import type { ModuleProps } from "./router";
import { ModuleLayout } from "./soc-nav";
import { label } from "./soc-ui";
import { Discover } from "./community/discover";
import { NewCommunity } from "./community/new-community";
import { CommunityPage } from "./community/community-page";
import { MyGroups, Networking } from "./community/my-groups";

export function CommunitiesModule(props: ModuleProps) {
  const [head, a] = props.segments;
  let body: React.ReactNode;
  if (head === "groups") body = <MyGroups me={props.me} />;
  else if (head === "networking") body = <Networking me={props.me} />;
  else if (a === "new") body = <NewCommunity me={props.me} />;
  else if (a) body = <CommunityPage slug={a} me={props.me} />;
  else body = <Discover me={props.me} />;
  return (
    <ModuleLayout
      title="Communities"
      active={"/" + props.segments.slice(0, a === "new" ? 2 : 1).join("/")}
      searchHref="/communities"
      items={[
        { href: "/communities", label: "Discover", icon: <Compass size={20} /> },
        { href: "/groups", label: "Your groups", icon: <UsersRound size={20} /> },
        { href: "/networking", label: "Networking", icon: <BriefcaseBusiness size={20} /> },
        { href: "/chats", label: "Group chats", icon: <MessagesSquare size={20} /> },
      ]}
      create={{ href: "/communities/new", label: "Create new community" }}
      categories={COMMUNITY_CATEGORIES.map((c) => ({
        href: `/communities?category=${c}`,
        label: label(c),
      }))}
    >
      {body}
    </ModuleLayout>
  );
}
export { ReactionBar } from "./community/discussion";
