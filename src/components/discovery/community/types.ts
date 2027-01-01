import { type UserCard } from "../soc-ui";

export type Community = {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  kind: string;
  visibility: string;
  memberCount: number;
  upcomingEvents?: number;
  city: { slug: string; name: string } | null;
  owner: UserCard;
  myRole?: string | null;
  myStatus?: string | null;
  canSee?: boolean;
  canManage?: boolean;
  pendingCount?: number;
  nextEvent?: { slug: string; title: string; startsAt: string; timezone: string } | null;
  lastPost?: { body: string; createdAt: string; author: string } | null;
};

export type EventLite = {
  id: string;
  slug: string;
  title: string;
  startsAt: string; timezone: string;
  venueName?: string;
  category?: string;
  imageUrl?: string;
  city?: { name: string };
};
