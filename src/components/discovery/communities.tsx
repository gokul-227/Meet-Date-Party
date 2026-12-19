"use client";
// Communities, groups and professional networking pages.
import type { ModuleProps } from "./router";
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
  return body;
}
export { ReactionBar } from "./community/discussion";
