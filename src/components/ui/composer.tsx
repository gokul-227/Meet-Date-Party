import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar, type AvatarUser } from "./avatar";
import { Card } from "./card";

export type ComposerAction = { label: string; icon: ReactNode; color?: string; href?: string; onClick?: () => void };

/**
 * "What's on your mind?" box: avatar + rounded prompt + action row.
 * The prompt either links (`href`) or calls `onOpen` (e.g. to open a Modal with the real form).
 */
export function Composer({
  user,
  prompt,
  href,
  onOpen,
  actions = [],
  id,
}: {
  user: AvatarUser;
  prompt?: string;
  href?: string;
  onOpen?: () => void;
  actions?: ComposerAction[];
  id?: string;
}) {
  const text = prompt ?? `What's on your mind${user?.name ? ", " + user.name.split(" ")[0] : ""}?`;
  return (
    <Card className="ui-composer" id={id} aria-label="Create a post">
      <div className="ui-composer__top">
        <Avatar user={user} />
        {href ? (
          <Link className="ui-composer__prompt" href={href}>
            {text}
          </Link>
        ) : (
          <button type="button" className="ui-composer__prompt" onClick={onOpen}>
            {text}
          </button>
        )}
      </div>
      {actions.length > 0 && (
        <div className="ui-composer__actions">
          {actions.map((a) => {
            const body = (
              <>
                <span style={{ color: a.color, display: "inline-flex" }} aria-hidden="true">
                  {a.icon}
                </span>
                <span>{a.label}</span>
              </>
            );
            return a.href ? (
              <Link key={a.label} className="ui-composer__action" href={a.href}>
                {body}
              </Link>
            ) : (
              <button key={a.label} type="button" className="ui-composer__action" onClick={a.onClick}>
                {body}
              </button>
            );
          })}
        </div>
      )}
    </Card>
  );
}
