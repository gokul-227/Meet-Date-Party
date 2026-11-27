import { z } from "zod";
export type PhotoDecision = "approved" | "pending" | "rejected";
export interface PhotoModerator {
  review(image: Buffer): Promise<PhotoDecision>;
}
/** Local development is explicitly approved; production fails closed to review. */
export class PhotoModerationProvider implements PhotoModerator {
  async review(image: Buffer): Promise<PhotoDecision> {
    const endpoint = process.env.PHOTO_MODERATION_URL;
    if (!endpoint)
      return process.env.NODE_ENV === "production" ? "pending" : "approved";
    const url = new URL(endpoint);
    if (process.env.NODE_ENV === "production" && url.protocol !== "https:")
      throw Object.assign(new Error("Photo moderation requires HTTPS"), {
        statusCode: 503,
      });
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "image/webp",
        ...(process.env.PHOTO_MODERATION_TOKEN
          ? { Authorization: "Bearer " + process.env.PHOTO_MODERATION_TOKEN }
          : {}),
      },
      body: new Uint8Array(image),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok)
      throw Object.assign(new Error("Photo moderation is unavailable"), {
        statusCode: 503,
      });
    return z
      .object({ status: z.enum(["approved", "pending", "rejected"]) })
      .parse(await response.json()).status;
  }
}
export const photoModerator: PhotoModerator = new PhotoModerationProvider();
