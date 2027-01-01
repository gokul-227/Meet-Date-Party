export type PhotoDecision = "approved" | "pending" | "rejected";
export class PhotoModerationProvider {
  async review(image: Buffer): Promise<PhotoDecision> {
    // The local worker reads only persisted, pending uploads.
    void image;
    return "pending";
  }
}
export const photoModerator = new PhotoModerationProvider();
