import { execFile } from "node:child_process";
export function score(
  input: Buffer,
  timeout = 8000,
  file = "scripts/photo/infer.cjs",
): Promise<number[] | null> {
  if (input.length > 8000000) return Promise.resolve(null);
  return new Promise((resolve) => {
    const child = execFile(
      process.execPath,
      [file],
      {
        timeout,
        killSignal: "SIGKILL",
        env: { NODE_ENV: "production", VIPS_CONCURRENCY: "1" },
      },
      (error, out) => {
        try {
          resolve(error ? null : JSON.parse(out));
        } catch {
          resolve(null);
        }
      },
    );
    child.stdin?.on("error", () => resolve(null)).end(input);
  });
}
export function classify(
  p: number[] | null,
  goodStanding: boolean,
  safe: number,
  priority: number,
) {
  if (
    !Array.isArray(p) ||
    p.length !== 5 ||
    p.some((x) => !Number.isFinite(x) || x < 0 || x > 1) ||
    Math.abs(p.reduce((a, b) => a + b) - 1) > 0.0001
  )
    return "doubtful";
  if (Math.max(p[1], p[3]) * 100 >= priority) return "forbidden";
  // Scores are drawing, hentai, neutral, porn, sexy.
  return goodStanding && (p[0] + p[2]) * 100 >= safe && (p[1] + p[3]) * 100 <= 5
    ? "safe"
    : "doubtful";
}
