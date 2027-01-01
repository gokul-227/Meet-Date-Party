// Creator subscriptions: checkout, confirm, cancel, renew, refund.
import {
  assertSelfConfirmAllowed,
  assertCheckoutOpen,
  freeSubscriptionAllowed,
  sandboxEvent,
} from "@/lib/payments";
import { recordSubscription } from "@/lib/analytics/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  assert,
  requireUser,
  verifiedUser,
  audit,
  activeSubscription,
  canViewProfile,
  requireProductionCreatorApproval,
} from "@/lib/security";
import { json, notification, id, type ApiCall } from "./shared";

export async function subscriptionRoutes({ req, route }: ApiCall, user: Awaited<ReturnType<typeof requireUser>>): Promise<Response | undefined> {
  if (route === "subscriptions/checkout") {
    // Paid checkouts are refused below by assertCheckoutOpen (503, "not open yet") before anything is
    // written; free subscriptions need no payment provider and stay open.
    await verifiedUser();
    const data = z
      .object({ creatorId: id, idempotencyKey: z.string().uuid() })
      .parse(await json(req));
    assert(
      data.creatorId !== user.id,
      400,
      "You cannot subscribe to yourself.",
    );
    const creator = await db.creatorProfile.findFirst({
      where: {
        userId: data.creatorId,
        user: { suspended: false, role: { in: ["CREATOR", "ADMIN"] } },
      },
    });
    assert(
      creator && (await canViewProfile(data.creatorId, user)),
      404,
      "Creator not found.",
    );
    await requireProductionCreatorApproval(data.creatorId);
    assertCheckoutOpen(creator.monthlyPriceCents);
    const result = await db.$transaction(
      async (tx) => {
        const old = await tx.paymentTransaction.findUnique({
          where: { idempotencyKey: data.idempotencyKey },
        });
        if (old) {
          assert(
            old.userId === user.id &&
              old.subscriptionId ===
                (
                  await tx.subscription.findUnique({
                    where: {
                      subscriberId_creatorId: {
                        subscriberId: user.id,
                        creatorId: data.creatorId,
                      },
                    },
                  })
                )?.id,
            409,
            "Checkout key already used.",
          );
          return old;
        }
        const s = await tx.subscription.findUnique({
          where: {
            subscriberId_creatorId: {
              subscriberId: user.id,
              creatorId: data.creatorId,
            },
          },
        });
        assert(
          !activeSubscription(s ?? null),
          409,
          "This subscription is already active.",
        );
        if (s) {
          const pending = await tx.paymentTransaction.findFirst({
            where: { subscriptionId: s.id, status: "PENDING" },
          });
          if (pending) return pending;
        }
        const sub = await tx.subscription.upsert({
          where: {
            subscriberId_creatorId: {
              subscriberId: user.id,
              creatorId: data.creatorId,
            },
          },
          create: {
            subscriberId: user.id,
            creatorId: data.creatorId,
            priceCents: creator.monthlyPriceCents,
            currency: "EUR",
          },
          update: {
            status: "PENDING",
            priceCents: creator.monthlyPriceCents,
            currency: "EUR",
          },
        });
        return tx.paymentTransaction.create({
          data: {
            userId: user.id,
            subscriptionId: sub.id,
            amountCents: creator.monthlyPriceCents,
            currency: "EUR",
            idempotencyKey: data.idempotencyKey,
          },
        });
      },
      { isolationLevel: "Serializable" },
    );
    await recordSubscription("subscription_started", user.id, "creator");
    return NextResponse.json({
      transactionId: result.id,
      amountCents: result.amountCents,
      status: result.status,
      mode: "sandbox",
    });
  }
  if (route === "subscriptions/confirm") {
    await verifiedUser();
    const { transactionId } = z
      .object({ transactionId: id })
      .parse(await json(req));
    const payment = await db.paymentTransaction.findFirst({
      where: { id: transactionId, userId: user.id },
      include: { subscription: { select: { creator: { select: { creator: { select: { monthlyPriceCents: true } } } } } } },
    });
    assert(payment, 404, "Transaction not found.");
    if (payment.status === "SUCCEEDED")
      return NextResponse.json({ ok: true, mode: "sandbox" });
    const price = payment.subscription.creator.creator?.monthlyPriceCents ?? -1;
    await sandboxEvent(payment.id, "payment.succeeded", { free: freeSubscriptionAllowed(payment.amountCents, price) });
    return NextResponse.json({ ok: true, mode: "sandbox" });
  }
  if (route === "subscriptions/cancel" || route === "subscriptions/renew") {
    if (route === "subscriptions/renew") assertSelfConfirmAllowed();
    const { subscriptionId } = z
      .object({ subscriptionId: id })
      .parse(await json(req));
    const s = await db.subscription.findFirst({
      where: { id: subscriptionId, subscriberId: user.id },
    });
    assert(
      s && activeSubscription(s),
      400,
      "Active subscription not found.",
    );
    const renew = route.endsWith("renew");
    await db.subscription.update({
      where: { id: s.id },
      data: { renew, status: renew ? "ACTIVE" : "CANCELED" },
    });
    if (!renew) await recordSubscription("subscription_cancelled", user.id, "creator");
    await notification(
      user.id,
      "subscription",
      renew
        ? "Renewal is on again."
        : "Renewal canceled. Access continues until the period ends.",
      "/subscriptions",
    );
    await audit(
      user.id,
      "subscription." + (renew ? "renew" : "cancel"),
      s.id,
    );
    return NextResponse.json({ ok: true });
  }
  if (route === "subscriptions/refund") {
    await verifiedUser();
    const { transactionId } = z
      .object({ transactionId: id })
      .parse(await json(req));
    const p = await db.paymentTransaction.findFirst({
      where: { id: transactionId, userId: user.id },
    });
    assert(p, 404, "Transaction not found.");
    await sandboxEvent(p.id, "payment.refunded");
    return NextResponse.json({ ok: true, mode: "sandbox" });
  }
}
