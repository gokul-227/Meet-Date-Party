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
