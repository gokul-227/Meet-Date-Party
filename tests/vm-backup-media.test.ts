// F053: the VM backup container also backs up both media volumes (encrypted, with retention) and can check and
// restore them. Runs the real ops/vm/backup/backup.sh with stand-ins for rclone and pg_dump; gpg and tar are real.
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const hasGpg = spawnSync("gpg", ["--version"]).status === 0;
const script = join(process.cwd(), "ops/vm/backup/backup.sh");
let root = "";
let env: Record<string, string | undefined> = {};

// rclone stand-in: "b2:" maps to a local folder. Supports the subcommands backup.sh uses.
const RCLONE = `#!/bin/sh
set -eu
map() { printf '%s' "$REMOTE/\${1#b2:}"; }
cmd=$1; shift
args=""; for a in "$@"; do case "$a" in -*) ;; *) args="$args $a" ;; esac; done
set -- $args
case "$cmd" in
  copyto) mkdir -p "$(dirname "$(map "$2")")"; cp "$1" "$(map "$2")" ;;
  rcat) mkdir -p "$(dirname "$(map "$1")")"; cat > "$(map "$1")" ;;
  cat) cat "$(map "$1")" ;;
  lsf) d=$(map "$1"); [ -d "$d" ] && (cd "$d" && find . -type f | sed 's#^\\./##') || true ;;
  delete) : ;;
  *) echo "unsupported rclone $cmd" >&2; exit 2 ;;
esac
`;

function run(...args: string[]) {
  return spawnSync("sh", [script, ...args], { env: env as NodeJS.ProcessEnv, encoding: "utf8" });
}

beforeAll(() => {
  if (!hasGpg) return;
  root = mkdtempSync(join(tmpdir(), "mdp-backup-"));
  const bin = join(root, "bin");
  mkdirSync(bin);
  writeFileSync(join(bin, "rclone"), RCLONE);
  writeFileSync(join(bin, "pg_dump"), "#!/bin/sh\necho \"dump $*\"\n");
  chmodSync(join(bin, "rclone"), 0o755);
  chmodSync(join(bin, "pg_dump"), 0o755);
  for (const d of ["remote", "local", "dating/sub", "restored"]) mkdirSync(join(root, d), { recursive: true });
  writeFileSync(join(root, "local", "a.webp"), "image-a");
  writeFileSync(join(root, "local", "b.webp"), "image-b", { mode: 0o600 });
  writeFileSync(join(root, "dating/sub", "c.jpg"), "image-c");
  env = {
    PATH: `${bin}:${process.env.PATH}`,
    REMOTE: join(root, "remote"),
    BACKUP_PASSPHRASE: "unit-test-passphrase",
    S3_BUCKET: "bucket",
    S3_ENDPOINT: "http://unused",
    AWS_ACCESS_KEY_ID: "x",
    AWS_SECRET_ACCESS_KEY: "x",
    SLACK_CHANNEL_DEFAULT: "",
    SLACK_CHANNEL_ALERTS_CRITICAL: "",
    MEDIA_DIRS: `local=${join(root, "local")} dating=${join(root, "dating")}`,
  };
});
afterAll(() => {
  if (root) rmSync(root, { recursive: true, force: true });
});

describe.skipIf(!hasGpg)("VM backup: media volumes", () => {
  it("uploads both databases and both media volumes, encrypted", () => {
    const r = run("backup");
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/backup ok .*media-local=2files media-dating=1files/);
    const files = execFileSync("find", [join(root, "remote"), "-type", "f"], { encoding: "utf8" }).trim().split("\n");
    expect(files.filter((f) => /\/backups\/\d{4}\/\d{2}\/\d{2}\/media-(local|dating)-\d{8}T\d{6}Z\.tar\.gpg$/.test(f))).toHaveLength(2);
    expect(files.filter((f) => /\/(mdp|dating)-.*\.dump\.gpg$/.test(f))).toHaveLength(2);
    for (const f of files) expect(readFileSync(f).includes(Buffer.from("image-a"))).toBe(false);
  });

  it("the restore check decrypts the newest archives and compares them with the live volumes", () => {
    const r = run("restore-media");
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("media restore ok (archived/live): local=2/2 dating=1/1");
  });

  it("restores one volume into an empty directory with identical files", () => {
    const target = join(root, "restored");
    const r = run("restore-media-to", "dating", target);
    expect(r.status).toBe(0);
    expect(readFileSync(join(target, "sub", "c.jpg"), "utf8")).toBe("image-c");
    expect(run("restore-media-to", "dating", target).status).not.toBe(0); // refuses a non-empty target
  });

  it("fails loudly when a media volume is not mounted, and when the archive cannot be decrypted", () => {
    const saved = env.MEDIA_DIRS;
    env = { ...env, MEDIA_DIRS: `local=${join(root, "nope")}` };
    const r = run("backup");
    expect(r.status).not.toBe(0);
    expect(r.stdout).toContain("media local: volume not mounted");
    env = { ...env, MEDIA_DIRS: saved, BACKUP_PASSPHRASE: "wrong" };
    expect(run("restore-media").status).not.toBe(0);
    env = { ...env, BACKUP_PASSPHRASE: "unit-test-passphrase" };
  });

  it("the compose file mounts both media volumes read-only into the backup container", () => {
    const compose = readFileSync("docker-compose.vm.yml", "utf8");
    const backup = compose.slice(compose.indexOf("\n  backup:"), compose.indexOf("\n  cloudflared:"));
    expect(backup).toContain("- media:/media/local:ro");
    expect(backup).toContain("- dating-media:/media/dating:ro");
    expect(readdirSync("ops/vm/backup")).toContain("backup.sh");
  });
});
