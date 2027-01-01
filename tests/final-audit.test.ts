import { discoveryMetadata } from "@/lib/seo";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@prisma/client";
import { z } from "zod";

const db = vi.hoisted(() => ({
  $transaction: vi.fn(), $queryRaw: vi.fn(), $executeRaw: vi.fn(),
  user: {findUnique: vi.fn(), updateMany: vi.fn(), findMany: vi.fn(), update: vi.fn()},
  userBlock: { findFirst: vi.fn(), count: vi.fn(), findMany: vi.fn() },
  userProfile: {findUnique: vi.fn()},
  session: {findUnique: vi.fn(), deleteMany: vi.fn()},
  loginCode: {findFirst: vi.fn(), create: vi.fn(), updateMany: vi.fn(), deleteMany: vi.fn()},
  media: {findUnique: vi.fn()},
  storyView: {findMany: vi.fn()}, story: {findUnique: vi.fn(),findMany: vi.fn()},
  conversationParticipant: {findFirst: vi.fn(), findUnique: vi.fn(), findMany: vi.fn()},
  conversation: {findFirst: vi.fn(),findUnique: vi.fn()},
  message: {findMany: vi.fn(),findFirst: vi.fn(),groupBy: vi.fn(),create:vi.fn()},
  notification: {create: vi.fn(), createMany: vi.fn(),findMany: vi.fn()},
  post: {findUnique: vi.fn(),findFirst:vi.fn(),findMany:vi.fn()},
  comment: {findMany:vi.fn()},
  like: {findUnique:vi.fn(),createMany:vi.fn(),groupBy:vi.fn(),updateMany:vi.fn()},
  follow: {findMany:vi.fn()}, subscription: {findMany:vi.fn(),findUnique:vi.fn()},
  creatorProfile: {findMany:vi.fn()},
  event: {findUnique:vi.fn(),findFirst:vi.fn(),findMany:vi.fn()},
  eventRsvp: {findUnique:vi.fn(),findFirst:vi.fn(),updateMany:vi.fn(),count:vi.fn()},
  eventInvite: {findUnique:vi.fn(),createManyAndReturn:vi.fn()},
  savedItem: {createMany:vi.fn(),deleteMany:vi.fn()},
  venue: {findFirst:vi.fn(),updateMany:vi.fn()},
  community: {findMany:vi.fn(),findUnique:vi.fn()},
  communityMember: {findUnique:vi.fn(),createMany:vi.fn(),delete:vi.fn()},
  outing: {findMany:vi.fn(),findUnique:vi.fn(),findUniqueOrThrow:vi.fn()},
  outingMember: {upsert:vi.fn(),count:vi.fn()},
  auditLog: {findFirst:vi.fn(),create:vi.fn()},
}));
vi.mock("@/lib/db",()=>({db}));
vi.mock("next/headers",()=>({cookies: async()=>({get:()=>({value:"session"})})}));
vi.mock("@/lib/mail",()=>({ sendLoginCode:vi.fn().mockRejectedValue(new Error("delivery failed")) }));
import { GET, POST } from "@/app/api/[...path]/route";
import { thread, feed, creatorCards } from "@/lib/queries";
import { readMedia } from "@/lib/storage";
import { issueCode } from "@/lib/login-code";
import { allowedGroups, unreadByConversation, visiblePeer } from "@/lib/discovery/chat-access";
import { notifyNewMessage, socialEventWhere, socialOutingWhere } from "@/lib/discovery/social-core";
import { httpUrl, type Ctx } from "@/lib/discovery/http";
import { socialHandler } from "@/lib/discovery/handlers/social";
import { creatorHandler } from "@/lib/discovery/handlers/creator";
import { adminHandler, removeTarget } from "@/lib/discovery/handlers/admin";
import { communitiesHandler } from "@/lib/discovery/handlers/communities";
import { outingsHandler } from "@/lib/discovery/handlers/outings";
import { eventsHandler } from "@/lib/discovery/handlers/events";
import { venuesHandler } from "@/lib/discovery/handlers/venues";
import { decideRsvp } from "@/lib/discovery/events-rules";
import { listedPostAccess } from "@/lib/discovery/creator-access";
import { bellItem } from "@/lib/notification-privacy";
import { eventSegments, parseEventSegment } from "@/lib/sitemap";
import { cancelDeletion, purgeUser } from "@/lib/account/deletion";
import { retainOnLoadError } from "@/components/dating/context";
const me = { id:"me", name:"Viewer", role:"SUBSCRIBER", suspended:false, ageConfirmedAt:new Date(), emailVerifiedAt:new Date() } as User;
const staff = (staffRole:User["staffRole"]):User => ({...me,role:"ADMIN",staffRole,email:"staff@example.test"});
const ctx = (route:string, body?:unknown,user:User|null=me):Ctx=>{
  const url = new URL("https://example.test/api/"+route);
  const method = body === undefined ? "GET" : "POST";
  return {req:new Request(url,{method,headers:{origin:url.origin,cookie:"fo_session=session"},body:JSON.stringify(body)}),path:route.split("?")[0].split("/"),route,url,method,user,staffVerified:true};
};
const api = (path:string, body?:unknown)=>{
  const c=ctx(path,body);
  return (body===undefined? GET : POST)(c.req,{params:Promise.resolve({path:c.path})});
};
const session=(user:User)=>db.session.findUnique.mockResolvedValue({user,expiresAt:new Date(Date.now()+100000),staffVerifiedAt:new Date()});
const post={id:"p", authorId:"peer", author:{id:"peer",suspended:false},published:true,removed:false,body:"body",preview:"preview",visibility:"PUBLIC",tier:null,ppvPriceCents:null};
const event={id:"event",createdById:"me",startsAt:new Date(Date.now()+86400000),status:"PUBLISHED",visibility:"PUBLIC",updatedAt:new Date()};
beforeEach(()=>{
  vi.clearAllMocks();
  vi.stubEnv("APP_URL","https://example.test");
  vi.stubEnv("PAYMENT_MODE","off");
  vi.stubEnv("ADMIN_STEP_UP","on");
  session(me);
  db.$transaction.mockImplementation(fn=>typeof fn==="function"?fn(db):Promise.all(fn));
  db.$queryRaw.mockResolvedValue([{count:1}]);
  db.userBlock.findFirst.mockResolvedValue(null);
  db.userBlock.findMany.mockResolvedValue([]);
  db.user.findUnique.mockResolvedValue({id:"peer",role:"CREATOR",suspended:false});
  db.event.findFirst.mockResolvedValue(event);
  db.venue.findFirst.mockResolvedValue({id:"v",status:"ACTIVE"});
  db.post.findUnique.mockResolvedValue(post);
  db.subscription.findUnique.mockResolvedValue(null);
});

describe("chat boundaries",()=>{
  it.each([undefined,{body:"hello"}])("denies direct IDs through the group endpoint (%j)",async body=>{
    db.conversationParticipant.findUnique.mockResolvedValue({conversation:{id:"c",kind:"DIRECT"}});
    await expect(socialHandler(ctx("chats/c/messages",body))).rejects.toMatchObject({status:404});
    expect(db.message.create).not.toHaveBeenCalled();
  });
  it("checks current RSVP, outing acceptance, community membership and canonical chat",async()=>{
    db.event.findMany.mockResolvedValue([]);
    db.outing.findMany.mockResolvedValue([{id:"o",conversationId:"other"}]);
    db.community.findMany.mockResolvedValue([{id:"c",conversationId:"c"}]);
    const result=await allowedGroups("me",["EVENT","OUTING","COMMUNITY"].map(kind=>({kind,id:kind[0].toLowerCase(),contextId:kind[0].toLowerCase()})));
    expect([...result]).toEqual(["c"]);
    expect(db.event.findMany.mock.calls[0][0].where.rsvps.some.status).toBe("GOING");
    expect(db.outing.findMany.mock.calls[0][0].where.OR[1].members.some.status).toBe("ACCEPTED");
    expect(db.community.findMany.mock.calls[0][0].where).toMatchObject({removed:false,members:{some:{userId:"me",status:"ACTIVE"}}});
  });
  it("filters both block directions on direct access before fetching history",async()=>{
    db.conversationParticipant.findFirst.mockResolvedValue(null);
    await expect(thread(me,"c")).rejects.toMatchObject({status:403});
    expect(db.conversationParticipant.findFirst.mock.calls[0][0].where.conversation.participants.every.user).toEqual(visiblePeer("me"));
    expect(db.message.findMany).not.toHaveBeenCalled();
  });
  it.each([50,51])("uses a stable, exclusive cursor for %i rows",async n=>{
    db.conversationParticipant.findFirst.mockResolvedValue({});
    db.message.findMany.mockResolvedValue(Array.from({length:n},(_,i)=>({id:String(i)})));
    const result=await thread(me,"c");
    expect(result.items).toHaveLength(50);
    expect(result.nextCursor).toBe(n===50?null:"49");
    expect(db.message.findMany.mock.calls[0][0].orderBy).toEqual([{createdAt:"desc"},{id:"desc"}]);
  });
  it("rejects foreign polling cursors",async()=>{
    db.conversationParticipant.findUnique.mockResolvedValue({conversation:{id:"c",kind:"GROUP"}});
    db.message.findFirst.mockResolvedValue(null);
    await expect(socialHandler(ctx("chats/c/messages?after=other"))).rejects.toMatchObject({status:400});
  });
  it("filters hidden senders from previews and batches unread counts",async()=>{
    const parts=["a","b"].map(id=>({conversationId:id,lastReadAt:new Date(),conversation:{id,kind:"GROUP",messages:[],_count:{participants:2}}}));
    db.conversationParticipant.findMany.mockResolvedValue(parts);
    db.message.groupBy.mockResolvedValue([{conversationId:"a",_count:{_all:3}}]);
    const r=await socialHandler(ctx("chats"));
    expect((await r!.json()).items).toMatchObject([{unread:3},{unread:0}]);
    expect(db.message.groupBy).toHaveBeenCalledOnce();
    expect(db.message.groupBy.mock.calls[0][0].where).toMatchObject({deletedAt:null,sender:visiblePeer("me")});
    expect(db.conversationParticipant.findMany.mock.calls[0][0].include.conversation.include.messages.where.sender).toEqual(visiblePeer("me"));
    expect(await unreadByConversation("me",[])).toEqual(new Map());
  });
  it("batches notifications and checks cooldown in the recipient query",async()=>{
    db.conversationParticipant.findMany.mockResolvedValue([{userId:"a"},{userId:"b"}]);
    db.conversation.findUnique.mockResolvedValue({kind:"GROUP"});
    await notifyNewMessage("g","me","Viewer","Title");
    expect(db.conversationParticipant.findMany.mock.calls[0][0].where.user.notifications.none.href).toBe("/chats/g");
    expect(db.notification.createMany.mock.calls[0][0].data).toHaveLength(2);
  });
  it("denies blocked attachments and requires live direct messages",async()=>{
    db.media.findUnique.mockResolvedValue({owner:{},ownerId:"peer",purpose:"message",posts:[],messages:[{}]});
    db.userBlock.findFirst.mockResolvedValue({id:"b"});
    await expect(readMedia("m",me)).rejects.toMatchObject({status:403});
    expect(db.media.findUnique.mock.calls[0][0].include.messages.where).toMatchObject({deletedAt:null,conversation:{kind:"DIRECT"}});
  });
  it("charges the message quota on direct sends",async()=>{
    db.conversation.findFirst.mockResolvedValue({participants:[]});
    await api("conversations/c/messages",{body:"x"});
    expect(db.$queryRaw.mock.calls.some(c=>c.includes("message:me"))).toBe(true);
  });
});

describe("creator and social privacy",()=>{
  it("prevents subscriber content via the PPV endpoint even without a tier",async()=>{
    db.post.findFirst.mockResolvedValue({...post,visibility:"SUBSCRIBERS"});
    const res=await creatorHandler(ctx("ppv/p"));
    expect(await res!.json()).toMatchObject({unlocked:false,body:null});
    expect(db.post.findFirst.mock.calls[0][0].where.communityId).toBeNull();
  });
  it("keeps the subscription check separate from tier or purchase entitlement",()=>{
    const gated={...post,visibility:"SUBSCRIBERS",ppvPriceCents:100};
    expect(listedPostAccess(gated,me,null,"SUCCEEDED")).toBe(false);
    expect(listedPostAccess(gated,me,{status:"ACTIVE",priceCents:50,currentPeriodEnd:new Date(Date.now()+60000)},"SUCCEEDED")).toBe(true);
    expect(listedPostAccess({...post,tier:{priceCents:100}},me,null,null)).toBe(false);
  });
  it("batches feed author checks and excludes blocked profiles at query time",async()=>{
    db.post.findMany.mockResolvedValue([{...post,author:{audience:[]},purchases:[],media:[],likes:[],bookmarks:[],_count:{}}]);
    const page=await feed(me);
    expect(page.items[0].author).not.toHaveProperty("audience");
    expect(db.post.findMany.mock.calls[0][0].where.author).toMatchObject(visiblePeer("me"));
    expect(db.user.findUnique).not.toHaveBeenCalled();
    await expect(feed(null,{mine:true})).rejects.toMatchObject({status:401});
  });
  it("scopes creator relationships to displayed candidates and disables checkout",async()=>{
    db.creatorProfile.findMany.mockResolvedValue([{userId:"a",user:{id:"a",_count:{}}}]);
    db.subscription.findMany.mockResolvedValue([]);db.follow.findMany.mockResolvedValue([]);
    expect((await creatorCards(me))[0].sandboxCheckout).toBe(false);
    expect(db.follow.findMany.mock.calls[0][0].where.followedId.in).toEqual(["a"]);
    expect(db.subscription.findMany.mock.calls[0][0].where.creatorId.in).toEqual(["a"]);
    expect(db.user.findUnique).not.toHaveBeenCalled();
  });
  it("requires request opt-in for explicit media and comment reads",async()=>{
    db.media.findUnique.mockResolvedValue({owner:{},ownerId:"peer",purpose:"post",posts:[{post:{...post,explicit:true}}],messages:[],processingStatus:"PENDING"});
    await expect(readMedia("m",me)).rejects.toMatchObject({status:403});
    await expect(readMedia("m",me,true)).rejects.toMatchObject({status:409});
    db.post.findUnique.mockResolvedValue({...post,explicit:true});
    expect((await api("comments/p")).status).toBe(403);
    db.comment.findMany.mockResolvedValue([]);
    expect((await api("comments/p?adult=1")).status).toBe(200);
    expect(db.comment.findMany.mock.calls[0][0].where.author).toEqual(visiblePeer("me"));
    await expect(socialHandler(ctx("social/comments/p"))).rejects.toMatchObject({status:403});
  });
  it("does not expose private community previews inside shares",async()=>{
    const share={...post,authorId:"me",sharedPostId:"secret"};
    const secret={...post,id:"secret",communityId:"g",community:{visibility:"PRIVATE"},preview:"secret body"};
    db.post.findUnique.mockImplementation(({where})=>where.id==="secret"?secret:share);
    db.communityMember.findUnique.mockResolvedValue(null);
    db.like.groupBy.mockResolvedValue([]);
    const r=await socialHandler(ctx("social/post/p"));
    expect(await r!.json()).toMatchObject({shared:null});
    await expect(socialHandler(ctx("social/post/secret"))).rejects.toMatchObject({status:404});
  });
  it("excludes blocked viewers from a story and filters followers in one query",async()=>{
    db.story.findUnique.mockResolvedValue({authorId:"me",expiresAt:new Date(Date.now()+60000)});
    db.storyView.findMany.mockResolvedValue([]);
    await socialHandler(ctx("stories/s/viewers"));
    expect(db.storyView.findMany.mock.calls[0][0].where.user).toEqual(visiblePeer("me"));
    db.story.findMany.mockResolvedValue([]);
    await socialHandler(ctx("stories"));
    expect(db.story.findMany.mock.calls[0][0].where.OR[1].author.followers.some.followerId).toBe("me");
    expect(db.follow.findMany).not.toHaveBeenCalled();
  });
  it("does not double-notify on concurrent likes",async()=>{
    db.like.findUnique.mockResolvedValue(null);db.like.createMany.mockResolvedValue({count:0});
    expect((await api("posts/p/like",{})).status).toBe(200);
    expect(db.like.createMany.mock.calls[0][0].skipDuplicates).toBe(true);
    expect(db.notification.create).not.toHaveBeenCalled();
  });
  it("blocks unavailable sandbox checkout before creating a payment",async()=>{
    expect((await api("subscriptions/checkout",{})).status).not.toBe(200);
    // Refused without writing anything: a missing post is 404, a real paid post is 503 "not open yet".
    await expect(creatorHandler(ctx("ppv/p/purchase",{}))).rejects.toMatchObject({status:404});
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});

describe("account and staff controls",()=>{
  it("locks issuance before inspecting the cooldown and reuses a recent send",async()=>{
    db.loginCode.findFirst.mockResolvedValue({createdAt:new Date()});
    const result=await issueCode("member@example.test");
    expect(result.code).toBeNull();
    expect(db.$executeRaw).toHaveBeenCalledBefore(db.loginCode.findFirst);
    expect(db.loginCode.create).not.toHaveBeenCalled();
  });
  it("rejects support overview access and requires step-up before staff changes",async()=>{
    session(staff("SUPPORT"));
    expect((await api("admin")).status).toBe(403);
    session(staff("OWNER"));
    expect((await api("admin/action",{action:"role",targetId:"peer",role:"ADMIN",note:"change role"})).status).toBe(428);
    expect(db.user.update).not.toHaveBeenCalled();
  });
  it.each(["suspend","unsuspend"])("refuses a moderator trying to %s staff",async action=>{
    session(staff("MODERATOR"));
    db.user.findUnique.mockResolvedValue({...staff("OWNER"),id:"peer"});
    expect((await api("admin/action",{action,targetId:"peer",note:"change status"})).status).toBe(403);
    expect(db.user.update).not.toHaveBeenCalled();
  });
  it("cannot suspend staff by removing reported content",async()=>{
    db.user.updateMany.mockResolvedValue({count:0});
    await expect(removeTarget("USER","staff")).rejects.toMatchObject({status:403});
    expect(db.user.updateMany.mock.calls[0][0].where.role).toEqual({not:"ADMIN"});
    expect(db.session.deleteMany).not.toHaveBeenCalled();
  });
  it.each(["reports","events","venues","subscriptions"])("validates %s filters before querying",async mod=>{
    await expect(adminHandler(ctx("admin-v2/"+mod+"?status=nonsense",undefined,staff("ADMIN")))).rejects.toBeInstanceOf(z.ZodError);
  });
  it("revokes the step-up code if mail fails",async()=>{
    const {consoleHandler}=await import("@/lib/admin/handler");
    db.loginCode.findFirst.mockResolvedValue(null);
    await expect(consoleHandler(ctx("console/users/step-up",{},staff("OWNER")))).rejects.toThrow("delivery failed");
    expect(db.loginCode.deleteMany.mock.calls.at(-1)?.[0].where).toMatchObject({usedAt:null,codeHash:expect.any(String)});
  });
  it("shares the legacy report quota and rejects blank reasons",async()=>{
    expect((await api("reports",{reason:" ".repeat(20)})).status).toBe(400);
    expect(db.$queryRaw.mock.calls.some(c=>c.includes("report:me"))).toBe(true);
  });
  it("does not restore discovery or lift staff suspension on cancellation",async()=>{
    db.user.findUnique.mockResolvedValue({...me,deletionRequestedAt:new Date(),deletionScheduledFor:new Date(Date.now()+60000),suspendedBeforeDeletion:true,deletedAt:null});
    expect(await cancelDeletion("me")).toBe(true);
    expect(db.user.update.mock.calls[0][0]).toMatchObject({where:{deletedAt:null,suspendedBeforeDeletion:true},data:{suspended:true}});
  });
  it("does not purge an account restored since the worker selected it",async()=>{
    db.user.findUnique.mockResolvedValue(me);
    await expect(purgeUser("me",{dueAt:new Date()})).rejects.toMatchObject({status:409});
    expect(db.$transaction).not.toHaveBeenCalled();
  });
  it("removes names from historical dating alerts without breaking deep links",()=>{
    for(const type of ["dating_match","dating_message"]){
      const alert=bellItem({type,href:"/dating/messages/c",text:"Dating: 2 new messages from Alex"});
      expect(alert.text).not.toContain("Alex");
      expect(alert.href).toBe("/dating/messages/c");
    }
  });
  it("discards revoked chat history but keeps messages on transient network failures",()=>{
    for(const status of [401,403,404,410])expect(retainOnLoadError(status)).toBe(false);
    expect(retainOnLoadError(503)).toBe(true);
  });
});
describe("event and group actions",()=>{
  it.each(["https://","https://user:pw@example.test","http://[bad"])("rejects malformed or credential-bearing link %s",url=>{
    expect(httpUrl.safeParse(url).success).toBe(false);
    expect(httpUrl.parse("https://example.test/tickets")).toContain("tickets");
  });
  it("does not let a declined member reset the decision through Interested",()=>{
    expect(decideRsvp({want:"INTERESTED",current:"DECLINED",capacity:3,goingOthers:0,requireApproval:false,waitlist:false,isManager:false})).toHaveProperty("error");
  });
  it("does not reserve using stale event terms",async()=>{
    db.$queryRaw.mockResolvedValueOnce([{count:1}]).mockResolvedValueOnce([{updatedAt:new Date(1)}]);
    await expect(eventsHandler(ctx("events/e/rsvp",{status:"GOING"}))).rejects.toMatchObject({status:409});
    expect(db.eventRsvp.count).not.toHaveBeenCalled();
  });
  it("rechecks the current RSVP after locking before cancelling",async()=>{
    db.$queryRaw.mockResolvedValueOnce([{count:1}]).mockResolvedValueOnce([event]);
    db.eventRsvp.findUnique.mockResolvedValueOnce({status:"GOING"}).mockResolvedValueOnce({status:"CANCELED"});
    const res=await eventsHandler(ctx("events/e/rsvp",{status:"NONE"}));
    expect(await res!.json()).toMatchObject({status:null});
    expect(db.eventRsvp.findUnique.mock.invocationCallOrder[1]).toBeGreaterThan(db.$queryRaw.mock.invocationCallOrder[1]);
  });
  it("rejects check-in for a canceled event",async()=>{
    db.event.findFirst.mockResolvedValue({...event,status:"CANCELED"});
    await expect(eventsHandler(ctx("events/e/check-in",{code:"ticket"}))).rejects.toMatchObject({status:409});
    expect(db.eventRsvp.updateMany).not.toHaveBeenCalled();
  });
  it("does not notify invitees when every invitation already exists",async()=>{
    db.user.findMany.mockResolvedValue([{id:"a",username:"member"}]);
    db.eventInvite.createManyAndReturn.mockResolvedValue([]);
    await eventsHandler(ctx("events/e/invite",{usernames:["member"]}));
    expect(db.notification.createMany).not.toHaveBeenCalled();
  });
  it("enforces the listing moderation tier on the standalone endpoints",async()=>{
    await expect(eventsHandler(ctx("events/e/moderate",{},staff("SUPPORT")))).rejects.toMatchObject({status:403});
    await expect(venuesHandler(ctx("venues/v/status",{},staff("SUPPORT")))).rejects.toMatchObject({status:403});
  });
  it("guards venue ownership when claims race",async()=>{
    db.auditLog.findFirst.mockResolvedValue({});
    db.venue.updateMany.mockResolvedValue({count:0});
    await expect(venuesHandler(ctx("venues/v/claim/approve",{userId:"peer"},staff("MODERATOR")))).rejects.toMatchObject({status:409});
    expect(db.venue.updateMany.mock.calls[0][0].where.claimedById).toBeNull();
  });
  it("does not reset an existing membership when two joins collide",async()=>{
    db.community.findUnique.mockResolvedValue({id:"g",visibility:"PUBLIC"});
    db.communityMember.findUnique.mockResolvedValue(null);
    db.communityMember.createMany.mockResolvedValue({count:0});
    await expect(communitiesHandler(ctx("communities/g/join",{}))).rejects.toMatchObject({status:409});
    expect(db.communityMember.createMany.mock.calls[0][0].skipDuplicates).toBe(true);
  });
  it("reject only applies to a pending member, never a fellow admin",async()=>{
    db.community.findUnique.mockResolvedValue({id:"g",visibility:"PUBLIC"});
    db.communityMember.findUnique.mockResolvedValue({role:"ADMIN",status:"ACTIVE"});
    await expect(communitiesHandler(ctx("communities/g/members",{action:"reject",userId:"other"}))).rejects.toMatchObject({status:409});
    expect(db.communityMember.delete).not.toHaveBeenCalled();
  });
  it("checks outing capacity after the lock, not on the original snapshot",async()=>{
    const outing={id:"o",hostId:"me",maxSize:2,status:"OPEN",members:[{userId:"peer",status:"REQUESTED"}]};
    db.outing.findUnique.mockResolvedValue(outing);
    db.outing.findUniqueOrThrow.mockResolvedValue({...outing,members:[...outing.members,{userId:"a",status:"ACCEPTED"}]});
    await expect(outingsHandler(ctx("outings/o/respond",{userId:"peer",action:"accept"}))).rejects.toMatchObject({status:409});
    expect(db.outingMember.upsert).not.toHaveBeenCalled();
    expect(db.$queryRaw.mock.invocationCallOrder[1]).toBeLessThan(db.outing.findUniqueOrThrow.mock.invocationCallOrder[0]);
  });
  it("keeps revoked memberships and nonpublic events out of saved items",()=>{
    const filter=socialOutingWhere(me);
    expect(filter.host).toEqual(visiblePeer("me"));
    expect(JSON.stringify(filter)).not.toContain("REMOVED");
    expect(JSON.stringify(filter)).toContain("ACCEPTED");
    expect(JSON.stringify(socialEventWhere(null))).toContain('"visibility":"PUBLIC"');
    expect(JSON.stringify(socialEventWhere(me))).toContain('"not":"CANCELED"');
  });
  it("sets a save idempotently and checks venue publication",async()=>{
    await socialHandler(ctx("saved/toggle",{targetType:"VENUE",targetId:"v",saved:true}));
    expect(db.venue.findFirst.mock.calls[0][0].where.status).toBe("ACTIVE");
    expect(db.savedItem.createMany.mock.calls[0][0].skipDuplicates).toBe(true);
    await socialHandler(ctx("saved/toggle",{targetType:"VENUE",targetId:"v",saved:false}));
    expect(db.savedItem.deleteMany.mock.calls[0][0].where.userId).toBe("me");
  });
});
describe("public indexing",()=>{
  it("keeps unlisted names out of metadata",async()=>{
    db.event.findUnique.mockResolvedValue({...event,title:"Private name",visibility:"UNLISTED"});
    expect(await discoveryMetadata(["events","unlisted-test"])).toMatchObject({title:"Event",robots:{index:false}});
  });
  it("paginates the event index across city/month boundaries",async()=>{
    const row={...event,city:{slug:"city"}};
    db.event.findMany.mockResolvedValueOnce(Array.from({length:2000},(_,i)=>({...row,id:String(i)}))).mockResolvedValueOnce([row]);
    const segments=await eventSegments();
    expect(segments[0].count).toBe(2001);
    expect(db.event.findMany.mock.calls[1][0].where.id).toEqual({gt:"1999"});
    expect(parseEventSegment("events_city_2026-13_0.xml")).toBeNull();
  });
});
