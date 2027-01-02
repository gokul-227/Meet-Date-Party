// Support inbox: tickets from the public /contact form (POST /api/contact) and staff replies/notes.
import { recordEvent } from "@/lib/analytics/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/security";
import { notifySupportTicket } from "@/lib/slack";
import { type Actor, audited, ci, paged, paging, writeAudit } from "./core";
import { maskEmail } from "./users";

/** 203.0.113.42 → 203.0.•.•; IPv6 keeps the first two groups. */
export function maskIp(ip: string | null) {
  if (!ip) return "";
  if (ip.includes(":")) return ip.split(":").slice(0, 2).join(":") + ":•";
  const p = ip.split(".");
  return p.length === 4 ? `${p[0]}.${p[1]}.•.•` : "•";
}

/** Full email and IP of a ticket; audited (spec 9.3 masking). */
export async function revealTicket(actor: Actor, id: string, via = "console") {
  const t = await db.supportTicket.findUnique({ where: { id }, select: { email: true, ip: true } });
  if (!t) throw new HttpError(404, "Ticket not found.");
  await writeAudit(actor, "admin.pii.reveal", id, "support ticket email+ip", via);
  return { email: t.email, ip: t.ip };
}

export const contactInput = z.object({
  name: z.string().trim().max(100).default(""),
  email: z.string().trim().toLowerCase().email().max(200),
  subject: z.string().trim().min(3).max(150),
  message: z.string().trim().min(10).max(5000),
  website: z.string().max(0).optional(), // honeypot: must stay empty
});

export async function createTicket(input: z.infer<typeof contactInput>, userId: string | null, ip: string) {
  const t = await db.supportTicket.create({ data: { name: input.name, email: input.email, subject: input.subject, message: input.message, userId, ip: ip.slice(0, 64) } });
  const kind = input.subject.toLowerCase();
  notifySupportTicket(t.id, kind === "enterprise inquiry" ? "growth.inquiry" : kind === "critical support" ? "support.critical" : "support.ticket");
  await recordEvent("support_requested", { userId, props: { channel: "contact_form" } });
  return { id: t.id };
}

export const ticketFilter = z.object({ q: z.string().max(100).optional(), status: z.enum(["OPEN", "PENDING", "CLOSED"]).optional(), page: z.coerce.number().optional(), take: z.coerce.number().optional() });

export async function listTickets(f: z.infer<typeof ticketFilter>) {
  const p = paging(f);
  const where: Prisma.SupportTicketWhereInput = { status: f.status, OR: f.q ? [{ email: ci(f.q) }, { subject: ci(f.q) }, { message: ci(f.q) }] : undefined };
  const [found, total, counts] = await Promise.all([
    db.supportTicket.findMany({ where, orderBy: { createdAt: "desc" }, take: p.take, skip: p.skip }),
    db.supportTicket.count({ where }),
    db.supportTicket.groupBy({ by: ["status"], _count: true }),
  ]);
  const rows = await withPeople(found);
  return { ...paged(rows, total, p), counts: Object.fromEntries(counts.map((c) => [c.status, c._count])) };
}

type TicketRow = Awaited<ReturnType<typeof db.supportTicket.findMany>>[number];
/**
 * Masks contact details and names the people behind a ticket: the member account that wrote it (when they were
 * signed in) and the staff member who took it, so staff can open the person without searching by e-mail.
 */
export async function withPeople(rows: TicketRow[]) {
  const ids = [...new Set(rows.flatMap((r) => [r.userId, r.assigneeId]).filter((x): x is string => !!x))];
  const people = ids.length ? await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, username: true } }) : [];
  const byId = new Map(people.map((u) => [u.id, u]));
  return rows.map((r) => ({
    ...r,
    email: maskEmail(r.email),
    ip: maskIp(r.ip),
    member: r.userId ? byId.get(r.userId) ?? null : null,
    assignee: r.assigneeId ? byId.get(r.assigneeId)?.username ?? null : null,
  }));
}

export const ticketAction = z.object({ status: z.enum(["OPEN", "PENDING", "CLOSED"]).optional(), note: z.string().trim().max(2000).default(""), assignToMe: z.boolean().optional() });

export async function updateTicket(actor: Actor, id: string, input: z.infer<typeof ticketAction>, via = "console") {
  const t = await db.supportTicket.findUnique({ where: { id } });
  if (!t) throw new HttpError(404, "Ticket not found.");
  const notes = [...((t.notes as unknown[]) ?? [])];
  if (input.note) notes.push({ at: new Date().toISOString(), by: actor.username, text: input.note });
  const status = input.status ?? t.status;
  const row = await audited(actor, "admin.ticket.update", id, via, (tx) => tx.supportTicket.update({
    where: { id },
    data: { status, notes: notes as Prisma.InputJsonValue, ...(input.assignToMe ? { assigneeId: actor.id } : {}) },
  }), `${t.status} → ${status}${input.note ? ": " + input.note.slice(0, 200) : ""}`);
  return (await withPeople([row]))[0];
}
