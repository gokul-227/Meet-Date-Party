import { clientLimit } from "@/lib/client-limit";
import { NextResponse } from "next/server";
import { processPaymentEvent } from "@/lib/payments";
import { HttpError } from "@/lib/security";
import { readBoundedBody } from "@/lib/request";
import { notifyPayment } from "@/lib/slack";

function eventType(raw: string) {
  try {
    const t = (JSON.parse(raw) as { type?: unknown }).type;
    return typeof t === "string" ? t.slice(0, 60) : "unknown";
  } catch {
    return "unparseable";
  }
}
export async function POST(req: Request) {
  try {
    await clientLimit(req, "webhook", 200);
    const raw = new TextDecoder().decode(await readBoundedBody(req, 16384));
    const result = await processPaymentEvent(raw, req.headers.get("x-fo-signature"));
    if (!(result as { duplicate?: boolean }).duplicate) notifyPayment(eventType(raw));
    return NextResponse.json(result);
  } catch (e) {
    notifyPayment("webhook rejected", { status: e instanceof HttpError ? e.status : 400, reason: e instanceof HttpError ? e.message : "Invalid payment event." });
    return NextResponse.json(
      { error: e instanceof HttpError ? e.message : "Invalid payment event." },
      { status: e instanceof HttpError ? e.status : 400 },
    );
  }
}
