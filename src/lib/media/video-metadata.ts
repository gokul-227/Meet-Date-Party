// Removes descriptive metadata from MP4 (ISO BMFF) uploads without re-encoding.
//
// Phones write the recording location, device model and capture time into `udta` and `meta` boxes (and XMP
// `uuid` boxes) at the top level, inside `moov` and inside each `trak`. Rewriting those boxes' type to `free`
// keeps every box size and every absolute sample offset (stco/co64) valid, so playback is unchanged, and the
// payload is zeroed so the old values are gone from the stored file as well.

const CONTAINERS = new Set(["moov", "trak"]);
const METADATA = new Set(["udta", "meta"]);
// XMP packet UUID (Adobe), used by some cameras and editors for location data.
const XMP_UUID = "be7acfcb97a942e89c71999491e3afac";

function boxType(buf: Buffer, at: number) {
  return buf.toString("latin1", at + 4, at + 8);
}

/** Walks the boxes in [start, end) and blanks metadata boxes; returns the number of boxes neutralized. */
function walk(buf: Buffer, start: number, end: number, depth: number): number {
  let blanked = 0;
  let at = start;
  while (at + 8 <= end) {
    let size = buf.readUInt32BE(at);
    let header = 8;
    if (size === 1) {
      if (at + 16 > end) break;
      const big = buf.readBigUInt64BE(at + 8);
      if (big > BigInt(end - at)) break;
      size = Number(big);
      header = 16;
    } else if (size === 0) size = end - at;
    if (size < header || at + size > end) break; // malformed: stop rather than guess
    const type = boxType(buf, at);
    const isXmp = type === "uuid" && size >= header + 16 && buf.toString("hex", at + header, at + header + 16) === XMP_UUID;
    if (METADATA.has(type) || isXmp) {
      buf.write("free", at + 4, "latin1");
      buf.fill(0, at + header, at + size);
      blanked++;
    } else if (CONTAINERS.has(type) && depth < 4) blanked += walk(buf, at + header, at + size, depth + 1);
    at += size;
  }
  return blanked;
}

/** Returns a copy of an MP4 file with location and other descriptive metadata neutralized. */
export function stripMp4Metadata(input: Buffer): Buffer {
  const out = Buffer.from(input);
  walk(out, 0, out.length, 0);
  return out;
}
