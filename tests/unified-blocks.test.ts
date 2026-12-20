// Unified blocks (owner decision 2026-12-06): UserBlock rows, including ones mirrored from dating, hide profiles
// and message threads in the social app both ways. Dating-side enforcement is tested in modules/dating/tests/unified.test.ts.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@prisma/client";
const mocks = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  userBlock: { findFirst: vi.fn(), findMany: vi.fn() },
  subscription: { findUnique: vi.fn() },
  conversation: { findMany: vi.fn() },
  message: { groupBy: vi.fn() },
}));
vi.mock("@/lib/db", () => ({ db: mocks }));
import { canViewProfile, isBlockedEitherWay } from "@/lib/security";
import { conversations } from "@/lib/queries";
const me = { id: "me", role: "SUBSCRIBER" } as User;
beforeEach(() => {
  vi.clearAllMocks();
  mocks.user.findUnique.mockResolvedValue({ id: "them", suspended: false, settings: { privateProfile: false } });
});
describe("unified blocks in the social app", () => {
  it("checks both directions", async () => {
    mocks.userBlock.findFirst.mockResolvedValue({ id: "b" });
    expect(await isBlockedEitherWay("me", "them")).toBe(true);
    expect(mocks.userBlock.findFirst.mock.calls[0][0].where.OR).toEqual([
      { blockerId: "me", blockedId: "them" },
      { blockerId: "them", blockedId: "me" },
    ]);
  });
  it("hides a public profile from a blocked or blocking viewer, but not from others or admins", async () => {
    mocks.userBlock.findFirst.mockResolvedValue({ id: "b" });
    expect(await canViewProfile("them", me)).toBe(false);
    expect(await canViewProfile("them", { id: "admin", role: "ADMIN" } as User)).toBe(true);
    mocks.userBlock.findFirst.mockResolvedValue(null);
    expect(await canViewProfile("them", me)).toBe(true);
    expect(await canViewProfile("them", null)).toBe(true);
  });
  it("drops conversations with blocked people from the inbox", async () => {
    const convo = (id: string, other: string) => ({
      id,
      updatedAt: new Date(),
      messages: [],
      participants: [
        { userId: "me", lastReadAt: new Date(0), user: { id: "me" } },
        { userId: other, lastReadAt: new Date(0), user: { id: other } },
      ],
    });
    mocks.conversation.findMany.mockResolvedValue([convo("c2", "friend")]);
    mocks.message.groupBy.mockResolvedValue([]);
    const list = await conversations(me);
    expect(mocks.conversation.findMany.mock.calls[0][0].where.participants.every.user).toMatchObject({
      blocksMade: { none: { blockedId: "me" } }, blocksReceived: { none: { blockerId: "me" } },
    });
    expect(list.map((c) => c.id)).toEqual(["c2"]);
  });
});
