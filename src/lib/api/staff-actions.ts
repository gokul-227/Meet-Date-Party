// The staff console's single action endpoint.
import { requireStepUp } from "@/lib/admin/handler";
import { setRole, setSuspended, touchesStaff } from "@/lib/admin/users";
import { legacyActionPermission, requirePermission } from "@/lib/admin/permissions";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { assert, requireUser, requireAdmin } from "@/lib/security";
import { json, id, type ApiCall } from "./shared";

export async function staffActionRoutes({ req, route }: ApiCall, user: Awaited<ReturnType<typeof requireUser>>): Promise<Response | undefined> {
  if (route === "admin/action") {
    await requireAdmin();
    const data = z
      .object({
        action: z.enum([
          "suspend",
          "unsuspend",
          "approve",
          "reject",
          "role",
          "remove",
          "restore",
          "resolve",
          "dismiss",
        ]),
        targetId: id,
        role: z.enum(["SUBSCRIBER", "CREATOR", "ADMIN"]).optional(),
        note: z.string().min(5).max(1000),
      })
      .parse(await json(req));
    // SEC-007: same per-action staff permissions as the console (granting ADMIN is OWNER-only).
    requirePermission(user, legacyActionPermission(data.action, data.role));
    if (data.action === "role") {
      assert(data.role, 400, "Choose a role.");
      if (await touchesStaff(data.targetId, data.role)) {
        requirePermission(user, "staff.manage");
        await requireStepUp({ req }, user);
      }
      return NextResponse.json(await setRole(user, data.targetId, data.role, data.note, "legacy"));
    }
    if (data.action === "suspend" || data.action === "unsuspend")
      return NextResponse.json(await setSuspended(user, data.targetId, data.action === "suspend", data.note, "legacy"));
    await db.$transaction(async (tx) => {
      if (["approve", "reject"].includes(data.action))
        await tx.creatorProfile.update({
          where: { userId: data.targetId },
          data: {
            verification:
              data.action === "approve" ? "APPROVED" : "REJECTED",
            verificationNote: data.note,
          },
        });
      if (["remove", "restore"].includes(data.action))
        await tx.post.update({
          where: { id: data.targetId },
          data: { removed: data.action === "remove" },
        });
      if (["resolve", "dismiss"].includes(data.action))
        await tx.report.update({
          where: { id: data.targetId },
          data: {
            reviewerId: user.id,
            status: data.action === "resolve" ? "RESOLVED" : "DISMISSED",
            resolution: data.note,
          },
        });
      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: "admin." + data.action,
          targetId: data.targetId,
          detail: data.note,
        },
      });
    });
    return NextResponse.json({ ok: true });
  }
}
