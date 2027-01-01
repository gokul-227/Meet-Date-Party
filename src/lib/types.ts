/** Serialized public DTOs. Secret/session/payment-provider credentials are never included. */
export interface Identity {
  id: string;
  name: string;
  username: string;
  avatarId: string | null;
  /** Has a public creator page to link to. */
  hasPage?: boolean;
}
export interface Creator extends Identity {
  sandboxCheckout?: boolean;
  coverId?: string | null;
  location?: string;
  website?: string;
  bio: string;
  category: string;
  monthlyPriceCents: number;
  followerCount: number;
  postCount: number;
  subscribed: boolean;
  /** False while paid creator subscriptions cannot be confirmed; free ones still work. */
  paymentsOpen?: boolean;
  following: boolean;
  verification: string;
}
export interface Attachment {
  id: string;
  mime: string;
  processingStatus?: string;
}
export interface Post {
  id: string;
  author: Identity;
  body: string | null;
  preview: string;
  visibility: "PUBLIC" | "SUBSCRIBERS";
  published: boolean;
  locked: boolean;
  explicit?: boolean;
  ageGated?: boolean;
  ppvPriceCents?: number | null;
  tier?: { id: string; name: string; priceCents: number } | null;
  createdAt: string;
  updatedAt: string;
  media: Attachment[];
  likeCount: number;
  commentCount: number;
  liked: boolean;
  bookmarked: boolean;
}
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}
export interface Message {
  id: string;
  sender: Identity;
  body: string;
  media: Attachment | null;
  /** Set when the sender deleted their account: show "Message deleted". */
  deletedAt?: string | null;
  createdAt: string;
}
export interface Conversation {
  id: string;
  other: Identity & { creator?: { category: string } | null };
  lastMessage: string;
  updatedAt: string;
  unread: number;
}
export interface Comment {
  id: string;
  author: Identity;
  body: string;
  createdAt: string;
}
export interface Preferences {
  emailNotifications: boolean;
  allowMessages: boolean;
  measureReturns?: boolean;
  privateProfile: boolean;
}
export interface Account extends Identity {
  role: "SUBSCRIBER" | "CREATOR" | "ADMIN";
  email: string;
  emailVerified: boolean;
  settings: Preferences | null;
}
export type Serialized<T> = T extends Date
  ? string
  : T extends (infer U)[]
    ? Serialized<U>[]
    : T extends object
      ? { [K in keyof T]: Serialized<T[K]> }
      : T;
export type Dashboard = Serialized<
  Awaited<ReturnType<typeof import("./queries").dashboard>>
>;
export type Administration = Serialized<
  Awaited<ReturnType<typeof import("./queries").adminData>>
>;
export type CreatorProfile = NonNullable<Dashboard["profile"]>;
export interface ActionResult {
  id?: string;
  transactionId?: string;
  ok?: boolean;
  mode?: string;
  status?: string;
  amountCents?: number;
  active?: boolean;
  following?: boolean;
  message?: string;
}
export type Act = (
  path: string,
  data: unknown,
  /** quiet: a background update (such as marking a chat read): no banner, no loading state, no reload. */
  options?: { quiet?: boolean },
) => Promise<ActionResult | undefined>;
export type CreatorProfileDTO = CreatorProfile;
export type DashboardDTO = Dashboard;
export type AdminDTO = Administration;
export type ActResult = ActionResult;
export type NotificationDTO = Serialized<import("@prisma/client").Notification> & { image?: string };
export type PaymentDTO = Serialized<
  import("@prisma/client").PaymentTransaction
>;
export type SubscriptionDTO = Serialized<
  import("@prisma/client").Subscription
> & { sandboxCheckout?: boolean; creator: Identity & { category: string | null; coverId: string | null }; transactions: PaymentDTO[]; entitled: boolean };
