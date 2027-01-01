import { paymentMode, sandboxAllowed } from "../../modules/dating/src/server/launch";
import { recordSubscription } from "@/lib/analytics/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "./db";
import {
  assert,
  activeSubscription,
  hash,
  sign,
  verifySignature,
  creatorApproved,
  manualCreatorApprovalRequired,
} from "./security";
const eventSchema = z.object({
  id: z.string().min(1).max(200),
  transactionId: z.string(),
  type: z.enum(["payment.succeeded", "payment.failed", "payment.refunded"]),
  timestamp: z.number().int(),
});
export interface PaymentProvider {
  name: string;
  verify(raw: string, signature: string | null): z.infer<typeof eventSchema>;
}
export const sandboxProvider: PaymentProvider = {
  name: "sandbox",
  verify(raw, signature) {
    const secret = process.env.PAYMENT_WEBHOOK_SECRET;
    assert(secret, 503, "Payment signing key is not configured.");
    assert(
      verifySignature(raw, signature, secret),
      401,
      "Invalid webhook signature.",
    );
    const event = eventSchema.parse(JSON.parse(raw));
    assert(
      Math.abs(Date.now() - event.timestamp) < 300000,
      400,
      "Payment event is outside the accepted timestamp window.",
    );
    return event;
  },
};
export function paymentProvider() {
  assert(
    paymentMode() === "sandbox",
    503,
    "Production billing is not enabled.",
  );
  return sandboxProvider;
}
export async function processPaymentEvent(
  raw: string,
  signature: string | null,
) {
  const provider = paymentProvider();
  const event = provider.verify(raw, signature);
  let convertedFor: string | null = null;
  const out = await db.$transaction(
    async (tx) => {
      const old = await tx.paymentEvent.findUnique({ where: { id: event.id } });
      if (old) {
        assert(
          old.payloadHash === hash(raw),
          409,
          "Payment event conflicts with an earlier event.",
        );
        return { duplicate: true };
      }
      const payment = await tx.paymentTransaction.findUnique({
        where: { id: event.transactionId },
        include: { subscription: true },
      });
      assert(
        payment && payment.provider === provider.name,
        404,
        "Transaction not found.",
      );
      await tx.paymentEvent.create({
        data: { id: event.id, payloadHash: hash(raw) },
      });
      const sub = payment.subscription;
      if (event.type === "payment.succeeded") {
        if (process.env.NODE_ENV === "production") {
          const creator = await tx.creatorProfile.findUnique({
            where: { userId: sub.creatorId },
            include: { user: { select: { suspended: true, role: true, ageConfirmedAt: true } } },
          });
          assert(
            creatorApproved(creator, creator?.user, await manualCreatorApprovalRequired()) &&
              creator &&
              ["CREATOR", "ADMIN"].includes(creator.user.role),
            403,
            "Creator is unavailable for subscription activation.",
          );
        }
        assert(
          payment.status === "PENDING",
          409,
          "Transaction cannot be completed in its current state.",
        );
        assert(
          !activeSubscription(sub),
          409,
          "This subscription already has an active paid period.",
        );
        assert(
          payment.amountCents === sub.priceCents &&
            payment.currency === sub.currency,
          409,
          "Transaction terms do not match the subscription.",
        );
        await tx.paymentTransaction.update({
          where: { id: payment.id },
          data: { status: "SUCCEEDED", providerEventId: event.id },
        });
        const start = Date.now();
        await tx.subscription.update({
          where: { id: sub.id },
          data: {
            status: "ACTIVE",
            currentPeriodEnd: new Date(start + 30 * 86400000),
          },
        });
        convertedFor = sub.subscriberId;
        await tx.notification.createMany({
          data: [
            {
              userId: sub.creatorId,
              type: "subscriber",
              text: "A subscriber joined your circle (sandbox).",
              href: "/creator/subscribers",
            },
            {
              userId: sub.subscriberId,
              type: "subscription",
              text: "Your sandbox subscription is active.",
              href: "/subscriptions",
            },
          ],
        });
      } else if (event.type === "payment.refunded") {
        assert(
          payment.status === "SUCCEEDED",
          409,
          "Only completed sandbox transactions can be refunded.",
        );
        await tx.paymentTransaction.update({
          where: { id: payment.id },
          data: { status: "REFUNDED" },
        });
        const laterPayment = await tx.paymentTransaction.findFirst({
          where: {
            subscriptionId: sub.id,
            status: "SUCCEEDED",
            id: { not: payment.id },
            updatedAt: { gte: payment.updatedAt },
          },
          orderBy: { updatedAt: "desc" },
        });
        if (!laterPayment)
          await tx.subscription.update({
            where: { id: sub.id },
            data: {
              status: "EXPIRED",
              renew: false,
              currentPeriodEnd: new Date(),
            },
          });
        await tx.notification.create({
          data: {
            userId: sub.subscriberId,
            type: "subscription",
            text: "Your sandbox refund was recorded.",
            href: "/subscriptions",
          },
        });
      } else {
        assert(
          payment.status === "PENDING",
          409,
          "Transaction is already finalized.",
        );
        await tx.paymentTransaction.update({
          where: { id: payment.id },
          data: { status: "FAILED" },
        });
      }
      await tx.auditLog.create({
        data: {
          action: event.type,
          targetId: payment.id,
          detail: "Verified sandbox provider event",
        },
      });
      return { duplicate: false };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
  if (!out.duplicate && convertedFor) await recordSubscription("subscription_converted", convertedFor, "creator");
  return out;
}
/**
 * CODE-001/SEC-005: a signed-in user may only self-confirm or self-refund a payment in the local/dev sandbox.
 * Defence in depth: production billing is disabled, but even PAYMENT_MODE=sandbox set by mistake in production
 * must never let a client mark its own payment as paid or refunded.
 */
export function selfConfirmAllowed() {
  return sandboxAllowed();
}
export function assertSelfConfirmAllowed() {
  assert(selfConfirmAllowed(), 403, "Payments are confirmed by the payment provider, not by the client.");
}
/** A free subscription has nothing to pay, so it needs no payment provider and works in production too. */
export function freeSubscriptionAllowed(amountCents: number, currentPriceCents: number) {
  return amountCents === 0 && currentPriceCents === 0 && paymentMode() === "sandbox" && !!process.env.PAYMENT_WEBHOOK_SECRET;
}
/**
 * Refuses a paid creator checkout before any record is written when nobody could confirm the payment afterwards.
 * Without this a member got as far as "confirm" and then a technical error, with a pending payment left behind.
 */
export function assertCheckoutOpen(amountCents: number) {
  assert(
    selfConfirmAllowed() || freeSubscriptionAllowed(amountCents, amountCents),
    503,
    "Paid subscriptions and tips are not open yet. You have not been charged.",
  );
}
export async function sandboxEvent(
  transactionId: string,
  type: z.infer<typeof eventSchema>["type"],
  opts: { free?: boolean } = {},
) {
  if (!(opts.free && type === "payment.succeeded")) assertSelfConfirmAllowed();
  paymentProvider();
  const raw = JSON.stringify({
    id: crypto.randomUUID(),
    transactionId,
    type,
    timestamp: Date.now(),
  });
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  assert(secret, 503, "Payment signing key is not configured.");
  return processPaymentEvent(raw, sign(raw, secret));
}
