// Support inbox: tickets from the public /contact form (POST /api/contact) and staff replies/notes.
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/security";
import { notifySecurity } from "@/lib/slack";
import { type Actor, ci, paged, paging, writeAudit } from "./core";

export const contactInput = z.object({
  name: z.string().trim().max(100).default(""),
  email: z.string().trim().toLowerCase().email().max(200),
  subject: z.string().trim().min(3).max(150),
  message: z.string().trim().min(10).max(5000),
  website: z.string().max(0).optional(), // honeypot: must stay empty
});

export async function createTicket(input: z.infer<typeof contactInput>, userId: string | null, ip: string) {
  const t = await db.supportTicket.create({ data: { name: input.name, email: input.email, subject: input.subject, message: input.message, userId, ip: ip.slice(0, 64) } });
  notifySecurity("New support ticket", { subject: input.subject.slice(0, 80), ticket: t.id });
  return { id: t.id };
}

export const ticketFilter = z.object({ q: z.string().max(100).optional(), status: z.enum(["OPEN", "PENDING", "CLOSED"]).optional(), page: z.coerce.number().optional(), take: z.coerce.number().optional() });

export async function listTickets(f: z.infer<typeof ticketFilter>) {
  const p = paging(f);
  const where: Prisma.SupportTicketWhereInput = { status: f.status, OR: f.q ? [{ email: ci(f.q) }, { subject: ci(f.q) }, { message: ci(f.q) }] : undefined };
  const [rows, total, counts] = await Promise.all([
    db.supportTicket.findMany({ where, orderBy: { createdAt: "desc" }, take: p.take, skip: p.skip }),
    db.supportTicket.count({ where }),
    db.supportTicket.groupBy({ by: ["status"], _count: true }),
  ]);
  return { ...paged(rows, total, p), counts: Object.fromEntries(counts.map((c) => [c.status, c._count])) };
}

export const ticketAction = z.object({ status: z.enum(["OPEN", "PENDING", "CLOSED"]).optional(), note: z.string().trim().max(2000).default(""), assignToMe: z.boolean().optional() });

export async function updateTicket(actor: Actor, id: string, input: z.infer<typeof ticketAction>, via = "console") {
  const t = await db.supportTicket.findUnique({ where: { id } });
  if (!t) throw new HttpError(404, "Ticket not found.");
  const notes = [...((t.notes as unknown[]) ?? [])];
  if (input.note) notes.push({ at: new Date().toISOString(), by: actor.username, text: input.note });
  const row = await db.supportTicket.update({
    where: { id },
    data: { status: input.status ?? t.status, notes: notes as Prisma.InputJsonValue, ...(input.assignToMe ? { assigneeId: actor.id } : {}) },
  });
  await writeAudit(actor, "admin.ticket.update", id, `${t.status} → ${row.status}${input.note ? ": " + input.note.slice(0, 200) : ""}`, via);
  return row;
}
