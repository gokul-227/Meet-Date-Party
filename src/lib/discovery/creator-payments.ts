import { sandboxAllowed } from "../../../modules/dating/src/server/launch";
// Sandbox payment events for pay-per-view purchases and tips (ADR-009).
// Uses the SAME approach as subscription confirmation in src/lib/payments.ts: an HMAC-SHA256 signed provider event
// (PAYMENT_WEBHOOK_SECRET), a 5-minute timestamp window, PaymentEvent idempotency keyed on the event id with a
// payload hash, a serializable transaction, and only a verified event may move a record to SUCCEEDED.
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { assert, hash, sign, verifySignature } from "@/lib/security";
import { paymentProvider } from "@/lib/payments";

export const creatorEventSchema = z.object({
  id: z.string().min(1).max(200),
  kind: z.enum(["ppv", "tip"]),
  recordId: z.string().min(1).max(100),
  type: z.enum(["payment.succeeded", "payment.failed", "payment.refunded"]),
  timestamp: z.number().int(),
});
export type CreatorEvent = z.infer<typeof creatorEventSchema>;
type Status = "PENDING" | "SUCCEEDED" | "REFUNDED" | "FAILED";

// State machine: PENDING -> SUCCEEDED | FAILED; SUCCEEDED -> REFUNDED. Everything else is rejected (409).
export function nextStatus(current: Status, type: CreatorEvent["type"]): Status | null {
  if (current === "PENDING" && type === "payment.succeeded") return "SUCCEEDED";
  if (current === "PENDING" && type === "payment.failed") return "FAILED";
  if (current === "SUCCEEDED" && type === "payment.refunded") return "REFUNDED";
  return null;
}

export function verifyCreatorEvent(raw: string, signature: string | null, secret: string | undefined, now = Date.now()) {
  assert(secret, 503, "Payment signing key is not configured.");
  assert(verifySignature(raw, signature, secret), 401, "Invalid webhook signature.");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    assert(false, 400, "Invalid payment event.");
  }
  const event = creatorEventSchema.parse(parsed);
  assert(Math.abs(now - event.timestamp) < 300000, 400, "Payment event is outside the accepted timestamp window.");
  return event;
}

export function signCreatorEvent(event: CreatorEvent, secret: string) {
  const raw = JSON.stringify(event);
  return { raw, signature: sign(raw, secret) };
}

export async function processCreatorEvent(raw: string, signature: string | null) {
  assert(sandboxAllowed(), 503, "Billing is disabled.");
  const provider = paymentProvider(); // refuses unless PAYMENT_MODE=sandbox
  const event = verifyCreatorEvent(raw, signature, process.env.PAYMENT_WEBHOOK_SECRET);
  return db.$transaction(
    async (tx) => {
      const old = await tx.paymentEvent.findUnique({ where: { id: event.id } });
      if (old) {
        assert(old.payloadHash === hash(raw), 409, "Payment event conflicts with an earlier event.");
        return { duplicate: true, status: null };
      }
      const record =
        event.kind === "ppv"
          ? await tx.postPurchase.findUnique({ where: { id: event.recordId }, include: { post: { select: { authorId: true, id: true } } } })
          : await tx.tip.findUnique({ where: { id: event.recordId } });
      assert(record && record.provider === provider.name, 404, "Payment record not found.");
      const status = nextStatus(record.status as Status, event.type);
      assert(status, 409, "Payment record cannot change in its current state.");
      await tx.paymentEvent.create({ data: { id: event.id, payloadHash: hash(raw) } });
      if (event.kind === "ppv") {
        const p = record as Prisma.PostPurchaseGetPayload<{ include: { post: { select: { authorId: true; id: true } } } }>;
        await tx.postPurchase.update({ where: { id: p.id }, data: { status } });
        if (status === "SUCCEEDED")
          await tx.notification.createMany({
            data: [
              { userId: p.post.authorId, type: "ppv", text: "A post was unlocked (sandbox pay-per-view).", href: "/creator/earnings" },
              { userId: p.userId, type: "ppv", text: "Post unlocked (sandbox).", href: "/feed" },
            ],
          });
      } else {
        const t = record as Prisma.TipGetPayload<object>;
        await tx.tip.update({ where: { id: t.id }, data: { status } });
        if (status === "SUCCEEDED")
          await tx.notification.create({
            data: {
              userId: t.recipientId,
              type: "tip",
              text: `You received a tip of ${(t.amountCents / 100).toFixed(2)} ${t.currency} (sandbox).`,
              href: "/creator/earnings",
            },
          });
      }
      await tx.auditLog.create({
        data: { action: `${event.kind}.${event.type}`, targetId: record.id, detail: "Verified sandbox provider event" },
      });
      return { duplicate: false, status };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

export async function sandboxCreatorEvent(kind: CreatorEvent["kind"], recordId: string, type: CreatorEvent["type"]) {
  assert(sandboxAllowed(), 503, "Billing is disabled.");
  paymentProvider();
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  assert(secret, 503, "Payment signing key is not configured.");
  const { raw, signature } = signCreatorEvent({ id: crypto.randomUUID(), kind, recordId, type, timestamp: Date.now() }, secret);
  return processCreatorEvent(raw, signature);
}
