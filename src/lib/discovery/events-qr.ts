// Tiny dependency-free QR Code encoder (ISO/IEC 18004): byte mode, error correction level M, versions 1-10
// (up to 213 bytes). Enough for ticket codes and short URLs. Structure follows the public specification;
// tested in tests/events-qr.test.ts (format/version BCH bits, Reed-Solomon vector, codeword placement round trip).

// [ecc codewords per block, group1 blocks, group1 data codewords, group2 blocks, group2 data codewords], level M
const BLOCKS_M: [number, number, number, number, number][] = [
  [0, 0, 0, 0, 0],
  [10, 1, 16, 0, 0],
  [16, 1, 28, 0, 0],
  [26, 1, 44, 0, 0],
  [18, 2, 32, 0, 0],
  [24, 2, 43, 0, 0],
  [16, 4, 27, 0, 0],
  [18, 4, 31, 0, 0],
  [22, 2, 38, 2, 39],
  [22, 3, 36, 2, 37],
  [26, 4, 43, 1, 44],
];
const ALIGN: number[][] = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
export const MAX_VERSION = 10;

export function dataCapacity(version: number) {
  const [, b1, d1, b2, d2] = BLOCKS_M[version];
  return b1 * d1 + b2 * d2;
}
/** Max payload bytes for a version in byte mode. */
export function byteCapacity(version: number) {
  const header = 4 + (version < 10 ? 8 : 16);
  return Math.floor((dataCapacity(version) * 8 - header) / 8);
}

// ── GF(256) Reed-Solomon (primitive polynomial 0x11D) ──
function gfMul(x: number, y: number) {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}
export function rsDivisor(degree: number) {
  const result = new Array<number>(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < result.length; j++) {
      result[j] = gfMul(result[j], root);
      if (j + 1 < result.length) result[j] ^= result[j + 1];
    }
    root = gfMul(root, 0x02);
  }
  return result;
}
export function rsRemainder(data: number[], divisor: number[]) {
  const result = new Array<number>(divisor.length).fill(0);
  for (const b of data) {
    const factor = b ^ (result.shift() as number);
    result.push(0);
    divisor.forEach((coef, i) => (result[i] ^= gfMul(coef, factor)));
  }
  return result;
}

// ── BCH codes for format and version information ──
/** 15-bit format bits for level M (bits 00) and mask 0-7, already XOR-masked with 0x5412. */
export function formatBits(mask: number) {
  const data = (0 << 3) | mask; // level M = 0b00
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}
/** 18-bit version information (versions >= 7). */
export function versionBits(version: number) {
  let rem = version;
  for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  return (version << 12) | rem;
}

const bit = (x: number, i: number) => ((x >>> i) & 1) !== 0;

export function utf8(text: string) {
  return Array.from(new TextEncoder().encode(text));
}

/** Data codewords (with padding) for the payload at a version. */
export function dataCodewords(bytes: number[], version: number) {
  const bits: number[] = [];
  const push = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  push(0b0100, 4);
  push(bytes.length, version < 10 ? 8 : 16);
  for (const b of bytes) push(b, 8);
  const capBits = dataCapacity(version) * 8;
  push(0, Math.min(4, capBits - bits.length));
  push(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < capBits; pad ^= 0xec ^ 0x11) push(pad, 8);
  const out: number[] = [];
  for (let i = 0; i < bits.length; i += 8) out.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  return out;
}

/** Split into blocks, append ECC, interleave: the final codeword sequence. */
export function interleave(data: number[], version: number) {
  const [ecLen, b1, d1, b2, d2] = BLOCKS_M[version];
  const blocks: { data: number[]; ecc: number[] }[] = [];
  const div = rsDivisor(ecLen);
  let k = 0;
  for (let i = 0; i < b1 + b2; i++) {
    const len = i < b1 ? d1 : d2;
    const dat = data.slice(k, k + len);
    k += len;
    blocks.push({ data: dat, ecc: rsRemainder(dat, div) });
  }
  const out: number[] = [];
  const maxData = Math.max(d1, d2);
  for (let i = 0; i < maxData; i++) for (const b of blocks) if (i < b.data.length) out.push(b.data[i]);
  for (let i = 0; i < ecLen; i++) for (const b of blocks) out.push(b.ecc[i]);
  return out;
}

export type QrCode = { version: number; size: number; mask: number; modules: boolean[][]; isFunction: boolean[][] };

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];
export const maskFn = (m: number) => MASKS[m];

/** Builds the function patterns (finders, timing, alignment, reserved format/version areas). */
export function functionTemplate(version: number) {
  const size = version * 4 + 17;
  const modules = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const isFunction = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const set = (x: number, y: number, dark: boolean) => {
    modules[y][x] = dark;
    isFunction[y][x] = true;
  };
  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  const finder = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy)),
          x = cx + dx,
          y = cy + dy;
        if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4);
      }
  };
  finder(3, 3);
  finder(size - 4, 3);
  finder(3, size - 4);
  const al = ALIGN[version];
  for (let i = 0; i < al.length; i++)
    for (let j = 0; j < al.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(al[i] + dx, al[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  drawFormat(modules, isFunction, 0);
  if (version >= 7) {
    const vb = versionBits(version);
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3),
        b = Math.floor(i / 3);
      set(a, b, bit(vb, i));
      set(b, a, bit(vb, i));
    }
  }
  return { size, modules, isFunction };
}

function drawFormat(modules: boolean[][], isFunction: boolean[][], mask: number) {
  const size = modules.length;
  const fb = formatBits(mask);
  const set = (x: number, y: number, dark: boolean) => {
    modules[y][x] = dark;
    isFunction[y][x] = true;
  };
  for (let i = 0; i <= 5; i++) set(8, i, bit(fb, i));
  set(8, 7, bit(fb, 6));
  set(8, 8, bit(fb, 7));
  set(7, 8, bit(fb, 8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(fb, i));
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(fb, i));
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(fb, i));
  set(8, size - 8, true); // dark module
}

/** Codeword placement order: list of [x, y] for every non-function module, in zigzag order. */
export function placementOrder(isFunction: boolean[][]) {
  const size = isFunction.length;
  const order: [number, number][] = [];
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++)
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!isFunction[y][x]) order.push([x, y]);
      }
  }
  return order;
}

function penalty(m: boolean[][]) {
  const size = m.length;
  let score = 0;
  // N1: runs of 5+ same colour in rows and columns
  for (let pass = 0; pass < 2; pass++)
    for (let a = 0; a < size; a++) {
      let run = 1;
      for (let b = 1; b < size; b++) {
        const cur = pass ? m[b][a] : m[a][b],
          prev = pass ? m[b - 1][a] : m[a][b - 1];
        if (cur === prev) run++;
        else {
          if (run >= 5) score += run - 2;
          run = 1;
        }
      }
      if (run >= 5) score += run - 2;
    }
  // N2: 2x2 blocks
  for (let y = 0; y < size - 1; y++)
    for (let x = 0; x < size - 1; x++) if (m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) score += 3;
  // N3: finder-like 1:1:3:1:1 patterns with 4 light modules on one side
  const pat = [true, false, true, true, true, false, true];
  const light = (get: (i: number) => boolean | undefined, from: number) => {
    for (let i = from; i < from + 4; i++) if (get(i) === true) return false;
    return true;
  };
  for (let a = 0; a < size; a++)
    for (let b = 0; b + 7 <= size; b++)
      for (let pass = 0; pass < 2; pass++) {
        const get = (i: number) => (i < 0 || i >= size ? false : pass ? m[i][a] : m[a][i]);
        if (pat.every((v, i) => get(b + i) === v) && (light(get, b - 4) || light(get, b + 7))) score += 40;
      }
  // N4: dark/light balance
  let dark = 0;
  for (const row of m) for (const v of row) if (v) dark++;
  const total = size * size;
  score += Math.floor(Math.abs(dark * 20 - total * 10) / total) * 10;
  return score;
}

/** Encode text (UTF-8, byte mode, level M). Throws when it does not fit version 10. */
export function encodeQr(text: string, forceMask?: number): QrCode {
  const bytes = utf8(text);
  let version = 1;
  while (version <= MAX_VERSION && byteCapacity(version) < bytes.length) version++;
  if (version > MAX_VERSION) throw new Error("Text too long for QR encoder.");
  const codewords = interleave(dataCodewords(bytes, version), version);
  const { size, modules: base, isFunction } = functionTemplate(version);
  const order = placementOrder(isFunction);
  const placed = base.map((r) => [...r]);
  order.forEach(([x, y], i) => {
    const cw = i >> 3;
    placed[y][x] = cw < codewords.length ? bit(codewords[cw], 7 - (i & 7)) : false;
  });
  let best: { mask: number; modules: boolean[][]; score: number } | null = null;
  for (let mask = 0; mask < 8; mask++) {
    if (forceMask !== undefined && mask !== forceMask) continue;
    const m = placed.map((r) => [...r]);
    const fn = isFunction.map((r) => [...r]);
    for (const [x, y] of order) if (MASKS[mask](x, y)) m[y][x] = !m[y][x];
    drawFormat(m, fn, mask);
    const score = penalty(m);
    if (!best || score < best.score) best = { mask, modules: m, score };
  }
  return { version, size, mask: best!.mask, modules: best!.modules, isFunction };
}

/** SVG path data ("M x y h1 v1 h-1 z" per dark module), quiet zone of 4 modules included in viewBox. */
export function qrSvgPath(qr: QrCode) {
  let d = "";
  qr.modules.forEach((row, y) => row.forEach((dark, x) => dark && (d += `M${x + 4} ${y + 4}h1v1h-1z`)));
  return { d, viewBox: `0 0 ${qr.size + 8} ${qr.size + 8}` };
}
