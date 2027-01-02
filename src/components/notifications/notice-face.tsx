"use client";
// The round or square picture at the start of a notification, with a coloured badge that says what kind it is.
import { BadgeCheck, Bell, CalendarCheck, CalendarClock, CalendarHeart, CalendarX, Flag, Heart, HeartHandshake, MapPin, MessageCircle, Share2, Sparkles, Star, Ticket, UserPlus, UsersRound, Wallet } from "lucide-react";
import { RemoteImg } from "@/components/remote-img";
import "./notice-face.css";

type Icon = typeof Bell;
const ICONS: Record<string, [Icon, string]> = {
  follow: [UserPlus, "violet"],
  like: [Heart, "pink"],
  comment: [MessageCircle, "green"],
  share: [Share2, "green"],
  message: [MessageCircle, "blue"],
  chat: [MessageCircle, "blue"],
  subscriber: [Star, "orange"],
  invite: [UserPlus, "green"],
  welcome: [Sparkles, "pink"],
  outing: [UsersRound, "orange"],
  community: [UsersRound, "violet"],
  organizer: [Ticket, "pink"],
  event: [CalendarHeart, "pink"],
  "event.invite": [CalendarHeart, "pink"],
  "event.changed": [CalendarClock, "orange"],
  "event.canceled": [CalendarX, "red"],
  "event.rsvp.request": [UserPlus, "violet"],
  "event.rsvp.approve": [CalendarCheck, "green"],
  "event.waitlist.promoted": [CalendarCheck, "green"],
  venue: [MapPin, "blue"],
  creator: [Star, "pink"],
  payout: [Wallet, "green"],
  ppv: [Wallet, "green"],
  report: [Flag, "blue"],
  dating_like: [Heart, "pink"],
  dating_match: [HeartHandshake, "pink"],
  dating_message: [MessageCircle, "pink"],
  dating_account: [BadgeCheck, "pink"],
  dating_photo: [BadgeCheck, "pink"],
};
export const noticeIcon = (type: string): [Icon, string] => ICONS[type] ?? ICONS[type.split(".")[0]] ?? [Bell, "violet"];

export function NoticeFace({ type, image, size = 68 }: { type: string; image?: string; size?: number }) {
  const [Icon, tone] = noticeIcon(type);
  return (
    <span className={"ntc" + (image ? " has-photo" : "")} data-tone={tone} style={{ width: size, height: size }} aria-hidden="true">
      {image && <RemoteImg src={image} fill sizes={size + "px"} className="ntc__img" />}
      <span className="ntc__badge">
        <Icon size={image ? Math.round(size * 0.24) : Math.round(size * 0.44)} strokeWidth={2.4} />
      </span>
    </span>
  );
}
