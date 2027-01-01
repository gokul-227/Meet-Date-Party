import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";
import { stripMp4Metadata } from "./media/video-metadata";
import { db } from "./db";
import { assert, token, HttpError, canRead, canViewProfile, isBlockedEitherWay } from "./security";
import { explicitVisible, isExplicit } from "./discovery/adult-content";
import { eventPicturePath } from "./media/event-picture";
import { socialEventWhere } from "./discovery/social-core";
import type { User } from "@prisma/client";
const root = () => path.join(process.cwd(), ".local", "media");
const s3 = () =>
  new S3Client({
    region: process.env.S3_REGION ?? "us-east-1",
    endpoint: process.env.S3_ENDPOINT,
    forcePathStyle: true,
  });
/**
 * SEC-002: re-encode images so EXIF/GPS/XMP metadata is dropped (sharp keeps none unless asked) and pixels are
 * auto-oriented first. Same format out as in; animated WebP keeps its frames. Videos are stored unchanged.
 */
export async function sanitizeImage(input: Buffer, mime: string, maxWidth?: number) {
  try {
    let img = sharp(input, { limitInputPixels: 50_000_000, animated: mime === "image/webp" }).rotate();
    if (maxWidth) img = img.resize({ width: maxWidth, withoutEnlargement: true });
    if (mime === "image/jpeg") return await img.jpeg({ quality: 90, mozjpeg: true }).toBuffer();
    if (mime === "image/png") return await img.png().toBuffer();
    return await img.webp({ quality: 90 }).toBuffer();
  } catch {
    throw new HttpError(400, "The image could not be processed.");
  }
}
export async function storeMedia(user: User, file: File, purpose: string) {
  assert(
    ["post", "message", "avatar", "cover", "event"].includes(purpose),
    400,
    "Invalid upload purpose.",
  );
  assert(
    file.size > 0 &&
      file.size <=
        (purpose === "avatar" || purpose === "cover" ? 5 : 10) * 1024 * 1024,
    400,
    "Upload must be smaller than 10 MB (5 MB for profile images).",
  );
  const original = Buffer.from(await file.arrayBuffer());
  // Type comes from the bytes (magic numbers), never from the client's name or Content-Type, so every file
  // (image or video) passes this allow-list before it is stored.
  const type = await fileTypeFromBuffer(original);
  assert(
    type &&
      [
        "image/jpeg",
        "image/png",
        "image/webp",
        "video/mp4",
        "video/webm",
      ].includes(type.mime),
    400,
    "Use a JPEG, PNG, WebP, MP4 or WebM file.",
  );
  assert(
    !["avatar", "cover", "event"].includes(purpose) || type.mime.startsWith("image/"),
    400,
    purpose === "event" ? "Choose a picture: JPEG, PNG or WebP." : "Profile images must be images.",
  );
  // Location and device metadata never reach storage: images are re-encoded, MP4 metadata boxes are blanked.
  const buffer = type.mime.startsWith("image/")
    ? await sanitizeImage(original, type.mime, purpose === "event" ? 1600 : undefined)
    : type.mime === "video/mp4"
      ? stripMp4Metadata(original)
      : original;
  const key = token() + "." + type.ext;
  if (process.env.MEDIA_DRIVER === "s3") {
    assert(process.env.S3_BUCKET, 503, "Storage is not configured.");
    await s3().send(
      new PutObjectCommand({
        Bucket: process.env.S3_BUCKET,
        Key: key,
        Body: buffer,
        ContentType: type.mime,
        ServerSideEncryption: "AES256",
      }),
    );
  } else {
    assert(
      process.env.NODE_ENV !== "production",
      503,
      "Configure private object storage for production.",
    );
    await mkdir(root(), { recursive: true, mode: 0o700 });
    await writeFile(path.join(root(), key), buffer, { mode: 0o600 });
  }
  return db.media.create({
    data: {
      ownerId: user.id,
      key,
      mime: type.mime,
      size: buffer.length,
      purpose,
      processingStatus: "READY",
    },
  });
}
export async function readMedia(id: string, user: User | null, adult = false) {
  const media = await db.media.findUnique({
    where: { id },
    include: {
      owner: { select: { suspended: true } },
      posts: { include: { post: true } },
      messages: {
        where: { deletedAt: null, conversation: { kind: "DIRECT", participants: { some: { userId: user?.id ?? "" } } } },
        select: { id: true }, take: 1,
      },
    },
  });
  assert(media && !media.owner.suspended, 404, "Media not found.");
  let allowed = user?.id === media.ownerId || user?.role === "ADMIN";
  if (!allowed && media.purpose === "avatar")
    allowed =
      !!(await db.user.findFirst({
        where: { avatarId: id, suspended: false },
      })) && (await canViewProfile(media.ownerId, user));
  if (!allowed && media.purpose === "cover")
    allowed =
      !!(await db.creatorProfile.findFirst({
        where: { coverId: id, user: { suspended: false } },
      })) && (await canViewProfile(media.ownerId, user));
  // An event picture is seen by whoever can open an event that uses it. Ids cannot be guessed, so unlisted events count;
  // 18+ events need an account; private ones an invitation or an answer.
  if (!allowed && media.purpose === "event")
    allowed = !!(await db.event.findFirst({
      where: {
        imageUrl: eventPicturePath(id),
        createdById: media.ownerId,
        OR: [
          socialEventWhere(user),
          { status: { in: ["PUBLISHED", "CANCELED"] }, visibility: { in: ["PUBLIC", "UNLISTED"] }, ...(user ? {} : { isAdult: false }) },
        ],
      },
      select: { id: true },
    }));
  for (const link of media.posts) {
    if (
      link.post.published &&
      !link.post.removed &&
      (!isExplicit(link.post) || explicitVisible(link.post, user, adult)) &&
      (await canRead(link.post.authorId, link.post.visibility, user, link.post.id))
    )
      allowed = true;
  }
  if (!allowed && user && media.messages.length)
    allowed = !(await isBlockedEitherWay(user.id, media.ownerId));
  assert(allowed, 403, "This media requires authorized access.");
  assert(
    media.processingStatus === "READY",
    409,
    "This media is still being processed.",
  );
  assert(
    [
      "image/jpeg",
      "image/png",
      "image/webp",
      "video/mp4",
      "video/webm",
    ].includes(media.mime),
    415,
    "Unsupported stored media type.",
  );
  try {
    if (process.env.MEDIA_DRIVER === "s3") {
      const result = await s3().send(
        new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: media.key }),
      );
      assert(result.Body, 404, "Media not found.");
      return {
        buffer: Buffer.from(await result.Body.transformToByteArray()),
        mime: media.mime,
      };
    }
    return {
      buffer: await readFile(path.join(root(), media.key)),
      mime: media.mime,
    };
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(404, "Media file unavailable.");
  }
}

/**
 * Deletes stored media objects by key (account purge, SEC-003/SEC-010). Missing objects count as deleted.
 * Returns the keys that could not be deleted so the caller can log/retry them. Does not touch Media rows.
 */
export async function deleteStoredObjects(keys: string[]): Promise<string[]> {
  const failed: string[] = [];
  if (!keys.length) return failed;
  if (process.env.MEDIA_DRIVER === "s3") {
    const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
    const client = s3();
    for (const key of keys) {
      try {
        await client.send(new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }));
      } catch {
        failed.push(key);
      }
    }
    return failed;
  }
  const { rm } = await import("node:fs/promises");
  for (const key of keys) {
    // Keys are server-generated (token + ext); refuse anything that could escape the media root.
    if (!/^[A-Za-z0-9._-]+$/.test(key)) {
      failed.push(key);
      continue;
    }
    await rm(path.join(root(), key), { force: true }).catch(() => failed.push(key));
  }
  return failed;
}
