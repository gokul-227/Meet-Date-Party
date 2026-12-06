"use client";
// Go Out Together (PART 10): hub, create outing, social profile settings, event companions and outing detail.
import { Bookmark, LockKeyhole, MessagesSquare, Moon } from "lucide-react";
import type { ModuleProps } from "./router";
import { ModuleLayout } from "./soc-nav";
import { OUTING_KIND_LABELS, SignInPrompt } from "./soc-ui";
import { Hub } from "./outing/hub";
import { NewOuting } from "./outing/outing-form";
import { type Profile } from "./outing/types";
import { ProfileSettings } from "./outing/profile-settings";
import { EventCompanions } from "./outing/event-companions";
import { OutingDetail } from "./outing/outing-detail";

export function GoTogetherModule(props: ModuleProps) {
  const [head, a, b] = props.segments;
  let body: React.ReactNode;
  if (head === "outings" && a) body = <OutingDetail id={a} me={props.me} />;
  else if (a === "new") body = <NewOuting me={props.me} />;
  else if (a === "settings")
    body = props.me ? (
      <ProfileSettings />
    ) : (
      <SignInPrompt what="edit your social profile" />
    );
  else if (a === "event" && b)
    body = <EventCompanions eventId={b} me={props.me} />;
  else body = <Hub me={props.me} />;
  return (
    <ModuleLayout
      title="Go together"
      active={
        head === "go-together"
          ? "/go-together" + (a && a !== "event" ? "/" + a : "")
          : ""
      }
      items={[
        { href: "/go-together", label: "Tonight & outings", icon: <Moon size={20} /> },
        {
          href: "/go-together/settings",
          label: "Profile & privacy",
          icon: <LockKeyhole size={20} />,
        },
        { href: "/chats", label: "Group chats", icon: <MessagesSquare size={20} /> },
        { href: "/saved", label: "Saved", icon: <Bookmark size={20} /> },
      ]}
      create={{ href: "/go-together/new", label: "Create new outing" }}
      categories={Object.entries(OUTING_KIND_LABELS).map(([k, v]) => ({
        href: `/go-together?kind=${k}`,
        label: v,
      }))}
    >
      {body}
    </ModuleLayout>
  );
}
export { OutingCard, PersonCard } from "./outing/cards";
export type { Outing, Person } from "./outing/types";
export { ProfileSettings } from "./outing/profile-settings";
