// Uploaded MP4 videos must not keep the recording location or other descriptive metadata.
import { describe, expect, it, vi } from "vitest";
import { stripMp4Metadata } from "@/lib/media/video-metadata";

const box = (type: string, ...children: Buffer[]) => {
  const payload = Buffer.concat(children);
  const head = Buffer.alloc(8);
  head.writeUInt32BE(8 + payload.length, 0);
  head.write(type, 4, "latin1");
  return Buffer.concat([head, payload]);
};
const raw = (s: string) => Buffer.from(s, "latin1");
const LOCATION = "+52.5200+013.4050/";
const XMP_UUID = Buffer.from("be7acfcb97a942e89c71999491e3afac", "hex");

function sample() {
  return Buffer.concat([
    box("ftyp", raw("isom\0\0\0\0isommp41")),
    box(
      "moov",
      box("mvhd", Buffer.alloc(100)),
      box("udta", box("\u00a9xyz", raw(LOCATION))),
      box("meta", raw("\0\0\0\0"), box("keys", raw("com.apple.quicktime.location.ISO6709")), box("ilst", raw(LOCATION))),
      box("trak", box("tkhd", Buffer.alloc(84)), box("udta", raw("camera model")), box("mdia", Buffer.alloc(16))),
    ),
    box("uuid", XMP_UUID, raw(`<x:xmpmeta>${LOCATION}</x:xmpmeta>`)),
    box("mdat", raw("frames-frames-frames")),
  ]);
}

function topTypes(buf: Buffer, start = 0, end = buf.length) {
  const out: string[] = [];
  for (let at = start; at + 8 <= end; at += buf.readUInt32BE(at)) out.push(buf.toString("latin1", at + 4, at + 8));
  return out;
}

describe("MP4 metadata stripping", () => {
  it("removes location, device and XMP metadata but keeps every size and the media data", () => {
    const input = sample();
    const out = stripMp4Metadata(input);
    expect(out.length).toBe(input.length);
    expect(out.toString("latin1")).not.toContain(LOCATION);
    expect(out.toString("latin1")).not.toContain("camera model");
    expect(out.toString("latin1")).not.toContain("com.apple.quicktime.location");
    expect(topTypes(out)).toEqual(["ftyp", "moov", "free", "mdat"]);
    const moovAt = input.indexOf(raw("moov")) - 4;
    expect(topTypes(out, moovAt + 8, moovAt + out.readUInt32BE(moovAt))).toEqual(["mvhd", "free", "free", "trak"]);
    expect(out.subarray(out.length - 20).toString("latin1")).toBe("frames-frames-frames");
    expect(input.toString("latin1")).toContain(LOCATION); // the input is not modified
  });

  it("leaves malformed or non-MP4 bytes unchanged", () => {
    const junk = Buffer.from("not an mp4 file at all, just bytes");
    expect(stripMp4Metadata(junk).equals(junk)).toBe(true);
    const truncated = sample().subarray(0, 60);
    expect(() => stripMp4Metadata(truncated)).not.toThrow();
  });

  it("is applied to MP4 uploads before storage", async () => {
    vi.resetModules();
    const writes: Buffer[] = [];
    vi.doMock("node:fs/promises", async (orig) => ({ ...(await orig<object>()), mkdir: vi.fn(), writeFile: vi.fn(async (_p: string, b: Buffer) => void writes.push(b)) }));
    vi.doMock("file-type", () => ({ fileTypeFromBuffer: async () => ({ mime: "video/mp4", ext: "mp4" }) }));
    vi.doMock("@/lib/db", () => ({ db: { media: { create: vi.fn(async ({ data }) => data) } } }));
    const { storeMedia } = await import("@/lib/storage");
    const file = new File([new Uint8Array(sample())], "clip.mp4", { type: "video/mp4" });
    await storeMedia({ id: "u1" } as never, file, "post");
    expect(writes).toHaveLength(1);
    expect(writes[0].toString("latin1")).not.toContain(LOCATION);
    vi.doUnmock("node:fs/promises");
    vi.doUnmock("file-type");
    vi.doUnmock("@/lib/db");
  });
});
