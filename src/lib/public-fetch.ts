// Downloads a text document from an address a member typed. The server must never be steered at its own network:
// every address the name resolves to has to be public, the connection goes to the checked address itself (no second
// lookup that could answer differently), and every redirect is checked again.
import http from "node:http";
import https from "node:https";
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";

const blocked = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(net, bits, "ipv4");
// Only 2000::/3 is public IPv6; inside it, 6to4, Teredo and documentation ranges can hide a private IPv4 address.
for (const [net, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16]] as const) blocked.addSubnet(net, bits, "ipv6");
const global6 = new BlockList();
global6.addSubnet("2000::", 3, "ipv6");

export function isPublicAddress(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) return !blocked.check(ip, "ipv4");
  return v === 6 && global6.check(ip, "ipv6") && !blocked.check(ip, "ipv6");
}

export class PublicFetchError extends Error {}

/** Accepts what people paste (webcal:// links, missing https://) and returns a checked URL. */
export function publicUrl(raw: string): URL {
  const text = raw.trim().replace(/^webcals?:\/\//i, "https://");
  const bad = () => new PublicFetchError("This is not a web address we can read. Paste the full link, starting with https://.");
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : "https://" + text);
  } catch {
    throw bad();
  }
  const host = url.hostname;
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.port || !host.includes(".") || host.endsWith(".") || host.startsWith("[") || isIP(host) || /\.(local|localhost|internal|lan|home|corp|arpa)$/i.test(host)) throw bad();
  url.hash = "";
  return url;
}

export type Resolver = (host: string, cb: (err: Error | null, addresses: LookupAddress[]) => void) => void;
const systemResolver: Resolver = (host, cb) => dnsLookup(host, { all: true }, (e, a) => cb(e, a ?? []));

export function guardedLookup(resolve: Resolver = systemResolver): LookupFunction {
  return (host, options, callback) => {
    resolve(host, (err, addresses) => {
      if (err) return callback(err as NodeJS.ErrnoException, "", 0);
      if (!addresses.length || !addresses.every((a) => isPublicAddress(a.address))) return callback(new PublicFetchError("This address does not belong to a public website."), "", 0);
      if ((options as { all?: boolean }).all) (callback as unknown as (e: null, a: LookupAddress[]) => void)(null, addresses);
      else callback(null, addresses[0].address, addresses[0].family);
    });
  };
}

type Opts = { accept?: string; maxBytes?: number; timeoutMs?: number; signal?: AbortSignal; resolve?: Resolver };

function once(url: URL, opts: Opts, signal: AbortSignal): Promise<{ status: number; location?: string; text: string }> {
  const maxBytes = opts.maxBytes ?? 3 * 1024 * 1024;
  return new Promise((done, fail) => {
    const req = (url.protocol === "https:" ? https : http).get(
      url,
      { lookup: guardedLookup(opts.resolve), signal, agent: false, headers: { "User-Agent": "MeetDateParty/1.0 (+https://meet-date-party.com; calendar import)", Accept: opts.accept ?? "*/*", "Accept-Encoding": "gzip, deflate, br" } },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400) {
          res.destroy();
          return done({ status, location: res.headers.location, text: "" });
        }
        const enc = String(res.headers["content-encoding"] ?? "").toLowerCase();
        const unpack = enc === "gzip" ? createGunzip() : enc === "br" ? createBrotliDecompress() : enc === "deflate" ? createInflate() : null;
        const stream = unpack ? res.pipe(unpack) : res;
        const chunks: Buffer[] = [];
        let size = 0;
        const stop = (e: Error) => {
          res.destroy();
          unpack?.destroy();
          fail(e);
        };
        stream.on("data", (c: Buffer) => {
          size += c.length; // counted after unpacking, so a small packed file cannot fill the memory
          if (size > maxBytes) return stop(new PublicFetchError("This calendar is too large to read."));
          chunks.push(c);
        });
        stream.on("end", () => done({ status, text: new TextDecoder().decode(Buffer.concat(chunks)) }));
        stream.on("error", stop);
        res.on("error", stop);
      },
    );
    req.on("error", fail);
  });
}

export async function publicText(raw: string, opts: Opts = {}): Promise<{ text: string; url: string }> {
  const timeout = AbortSignal.timeout(opts.timeoutMs ?? 15_000);
  const signal = opts.signal ? AbortSignal.any([timeout, opts.signal]) : timeout;
  let url = publicUrl(raw);
  for (let hop = 0; hop <= 4; hop++) {
    let res: Awaited<ReturnType<typeof once>>;
    try {
      res = await once(url, opts, signal);
    } catch (e) {
      if (e instanceof PublicFetchError) throw e;
      throw new PublicFetchError(timeout.aborted ? "The website took too long to answer." : "We could not reach this website. Check the link and try again.");
    }
    if (res.location) {
      url = publicUrl(new URL(res.location, url).href);
      continue;
    }
    if (res.status !== 200) throw new PublicFetchError(`The website did not give us the calendar (answer ${res.status}). Is the link public?`);
    return { text: res.text, url: url.href };
  }
  throw new PublicFetchError("This link redirects too many times.");
}
