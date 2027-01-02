import { it, expect, vi } from "vitest";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { readFile, mkdir, writeFile, unlink } from "node:fs/promises";
import sharp from "sharp";
import { checkPhotos } from "../scripts/photo/worker";
import { score } from "../scripts/photo/check";
const setting = vi.hoisted(() => vi.fn());
vi.mock("@/lib/platform-settings", () => ({ setting }));
const notify = vi.hoisted(() => vi.fn());
vi.mock("@/lib/discovery/events-data", () => ({ notify }));
vi.mock("../scripts/photo/check", async (original) => ({
  ...(await original<typeof import("../scripts/photo/check")>()),
  score: vi.fn(),
}));
it.runIf(process.env.DATING_DATABASE_URL)(
  "keeps checks off by default, records decisions once and preserves staff overrides",
  async () => {
    const schema = "photos_" + randomUUID().replaceAll("-", "");
    const url = new URL(process.env.DATING_DATABASE_URL!);
    url.searchParams.set("options", "-c search_path=" + schema);
    const client = new pg.Client({ connectionString: url.href });
    await client.connect();
    const file = randomUUID() + ".webp";
    const dir = "modules/dating/.data/media/";
    try {
      vi.stubEnv("DATING_DATABASE_URL", url.href);
      await client.query("CREATE SCHEMA " + schema);
      for (const migration of ["001_initial", "002_unified_identity", "010_photo_checks"]) {
        await client.query(
          await readFile(
            "modules/dating/migrations/" + migration + ".sql",
            "utf8",
          ),
        );
      }
      await mkdir(dir, { recursive: true });
      await writeFile(
        dir + file,
        await sharp({
          create: { width: 64, height: 64, channels: 3, background: "blue" },
        })
          .webp()
          .toBuffer(),
      );
      const user = (
        await client.query(
          "INSERT INTO users(email,password_hash,dob) VALUES('fixture@example.invalid','unused','1990-01-01') RETURNING id",
        )
      ).rows[0].id;
      const member = randomUUID();
      await client.query("INSERT INTO profiles(user_id,name) VALUES($1,'Fixture')", [user]);
      await client.query("INSERT INTO identity_links(dating_user_id,fo_user_id) VALUES($1,$2)", [user, member]);
      const add = async (status: string) =>
        (
          await client.query(
            "INSERT INTO profile_photos(user_id,storage_key,position,moderation_status) VALUES($1,$2,0,$3) RETURNING id",
            [user, file, status],
          )
        ).rows[0].id;
      const id = await add("pending");
      setting.mockResolvedValue(false);
      await checkPhotos();
      expect((await client.query("SELECT * FROM photo_checks")).rowCount).toBe(
        0,
      );
      setting.mockImplementation(async (key, fallback) =>
        key === "photos.enabled" ? true : fallback,
      );
      vi.mocked(score)
        .mockResolvedValueOnce([0, 0, 1, 0, 0])
        .mockResolvedValueOnce([0, 0, 0, 1, 0])
        .mockResolvedValueOnce([0, 0, 1, 0, 0]);
      await checkPhotos();
      const status = async () =>
        (
          await client.query(
            "SELECT moderation_status FROM profile_photos WHERE id=$1",
            [id],
          )
        ).rows[0].moderation_status;
      expect(await status()).toBe("approved");
      expect(notify).toHaveBeenCalledExactlyOnceWith([member], "dating_account", expect.stringContaining("photo is approved"), "/dating/onboarding");
      await client.query(
        "UPDATE profile_photos SET moderation_status='rejected' WHERE id=$1",
        [id],
      );
      await add("pending");
      await checkPhotos();
      expect(await status()).toBe("rejected");
      // A member with a rejected photo waits for staff even when the next photo looks harmless.
      const next = await add("pending");
      await checkPhotos();
      expect(
        (await client.query("SELECT moderation_status FROM profile_photos WHERE id=$1", [next])).rows[0].moderation_status,
      ).toBe("pending");
      expect(
        (await client.query("SELECT result FROM photo_checks ORDER BY result"))
          .rows,
      ).toEqual([{ result: "doubtful" }, { result: "forbidden" }, { result: "safe" }]);
      expect(
        (
          await client.query(
            "SELECT * FROM audit_events WHERE action LIKE 'photo.check.%'",
          )
        ).rowCount,
      ).toBe(3);
      // A member who already asked to publish goes live as soon as the photo passes, and is told so.
      const ready = (
        await client.query(
          "INSERT INTO users(email,password_hash,dob,email_verified) VALUES('ready@example.invalid','unused','1990-01-01',true) RETURNING id",
        )
      ).rows[0].id;
      const readyMember = randomUUID();
      await client.query(
        "INSERT INTO profiles(user_id,name,bio,location_consent,latitude,longitude,interests,onboarding_step) VALUES($1,'Ready','Hi there',true,52.5,13.4,ARRAY['Music'],13)",
        [ready],
      );
      await client.query("INSERT INTO identity_links(dating_user_id,fo_user_id) VALUES($1,$2)", [ready, readyMember]);
      await client.query("INSERT INTO profile_photos(user_id,storage_key,position,moderation_status) VALUES($1,$2,0,'pending')", [ready, file]);
      vi.mocked(score).mockResolvedValueOnce([0, 0, 1, 0, 0]);
      vi.mocked(notify).mockClear();
      await checkPhotos();
      expect((await client.query("SELECT complete FROM profiles WHERE user_id=$1", [ready])).rows[0].complete).toBe(true);
      expect(notify).toHaveBeenCalledExactlyOnceWith([readyMember], "dating_account", expect.stringContaining("profile is live"), "/dating/discover");
    } finally {
      vi.unstubAllEnvs();
      await unlink(dir + file).catch(() => {});
      await client.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
      await client.end();
    }
  },
);
