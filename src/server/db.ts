import { attachDatabasePool } from "@vercel/functions";
import pg from "pg";

/**
 * The small slice of a Postgres client the service needs. The app uses `pg`
 * (Neon on Vercel, the local Docker database otherwise); the tests use PGlite,
 * an in-process Postgres, through the same interface.
 */
export interface Queryable {
  query<R = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: R[]; rowCount: number }>;
}

export interface Db extends Queryable {
  /** Runs `work` in one transaction: committed if it resolves, rolled back if it throws. */
  transaction<T>(work: (q: Queryable) => Promise<T>): Promise<T>;
}

// Sums and counts come back as int8; every amount here fits a JS number. Dates
// (`spent_on`) stay "YYYY-MM-DD" strings so no time zone can shift them.
export const INT8_OID = 20;
export const DATE_OID = 1082;
const types = {
  getTypeParser(oid: number, format?: "text" | "binary") {
    if (oid === INT8_OID) return (v: string) => Number(v);
    if (oid === DATE_OID) return (v: string) => v;
    return pg.types.getTypeParser(oid, format);
  },
} as pg.CustomTypesConfig;

export function createPgDb(connectionString: string): Db {
  const pool = new pg.Pool({ connectionString, max: 5, types });
  // On Vercel Fluid Compute, close idle connections before an instance is suspended.
  attachDatabasePool(pool);
  const wrap = (c: pg.Pool | pg.PoolClient): Queryable => ({
    async query(sql, params) {
      const r = await c.query(sql, params as unknown[]);
      return { rows: r.rows, rowCount: r.rowCount ?? 0 };
    },
  });
  return {
    ...wrap(pool),
    async transaction(work) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const out = await work(wrap(client));
        await client.query("COMMIT");
        return out;
      } catch (e) {
        await client.query("ROLLBACK").catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
  };
}
