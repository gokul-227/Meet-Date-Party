import "./config.ts";
import pg from "pg";
export const pool = new pg.Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgres://pairly:pairly_local@127.0.0.1:55439/pairly",
});
export const query = (sql: string, args: unknown[] = []) =>
  pool.query(sql, args);
export async function transaction<T>(
  fn: (q: typeof query) => Promise<T>,
): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const result = await fn((s, a) => c.query(s, a));
    await c.query("COMMIT");
    return result;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
