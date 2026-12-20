"use client";
// Go Out Together (PART 10): hub, create outing, social profile settings, event companions and outing detail.
import type { ModuleProps } from "./router";
import { SignInPrompt } from "./soc-ui";
import { Hub } from "./outing/hub";
import { NewOuting } from "./outing/outing-form";
import { type Profile } from "./outing/types";
import { ProfileSettings } from "./outing/profile-settings";
import { EventCompanions } from "./outing/event-companions";
import { OutingDetail } from "./outing/outing-detail";

export function GoTogetherModule(props: ModuleProps) {
  const [head, a, b] = props.segments;
  let body: React.ReactNode;
  if (a === "new") body = <NewOuting me={props.me} />; // also /outings/new
  else if (head === "outings" && a) body = <OutingDetail id={a} me={props.me} />;
  else if (a === "settings")
    body = props.me ? (
      <ProfileSettings />
    ) : (
      <SignInPrompt what="edit your social profile" headingLevel={1} />
    );
  else if (a === "event" && b)
    body = <EventCompanions eventId={b} me={props.me} />;
  else body = <Hub me={props.me} />;
  return body;
}
export { OutingCard, PersonCard } from "./outing/cards";
export type { Outing, Person } from "./outing/types";
export { ProfileSettings } from "./outing/profile-settings";
