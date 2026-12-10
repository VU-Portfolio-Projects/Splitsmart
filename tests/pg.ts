import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { DATE_OID, INT8_OID, type Db, type Queryable } from "@/server/db";

/**
 * A fresh in-process Postgres with the real migrations applied, behind the same
 * `Db` interface the app uses. No Docker needed for the unit suite.
 */
export async function testDb(): Promise<Db & { pg: PGlite }> {
  const pg = new PGlite({ parsers: { [INT8_OID]: (v: string) => Number(v), [DATE_OID]: (v: string) => v } });
  await migrate(drizzle({ client: pg }), { migrationsFolder: "drizzle" });
  const wrap = (c: Pick<PGlite, "query">): Queryable => ({
    async query(sql, params) {
      const r = await c.query(sql, params);
      return { rows: r.rows as never[], rowCount: Math.max(r.affectedRows ?? 0, r.rows.length) };
    },
  });
  // PGlite runs one connection, so transactions are serialised by a simple queue.
  let chain: Promise<unknown> = Promise.resolve();
  return {
    pg,
    ...wrap(pg),
    transaction(work) {
      const run = chain.then(() => pg.transaction((tx) => work(wrap(tx))));
      chain = run.catch(() => {});
      return run;
    },
  };
}
