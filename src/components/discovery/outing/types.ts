import { type UserCard } from "../soc-ui";

export type Outing = {
  id: string;
  kind: string;
  title: string;
  description: string;
  startsAt: string;
  maxSize: number;
  status: string;
  visibility: string;
  host: UserCard;
  city: { slug: string; name: string; timezone: string };
  event: { id: string; slug: string; title: string; startsAt: string; category?: string; imageUrl?: string | null } | null;
  venue: { id: string; slug: string; name: string } | null;
  size: number;
  members: { user: UserCard; status: string }[];
  pending: { user: UserCard; status: string; message: string; at: string }[];
  isHost: boolean;
  myStatus: string | null;
  conversationId: string | null;
};
export type Person = {
  user: UserCard;
  headline: string;
  interests: string[];
  intents: string[];
  score: number;
  reasons: string[];
  lookingForCompany?: boolean;
  outingId?: string | null;
};

export type Profile = {
  bio: string;
  headline: string;
  company: string;
  profession: string;
  homeCity: { slug: string; name: string } | null;
  interests: string[];
  musicGenres: string[];
  intents: string[];
  languages: string[];
  showInGoTogether: boolean;
  showAttendance: boolean;
  openToNetworking: boolean;
};
