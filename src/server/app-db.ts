import "server-only";
import { env } from "@/env";
import { createPgDb, type Db } from "./db";
import { SplitService } from "./service";

const g = globalThis as unknown as { __splitsmartDb?: Db };

/** One small pool per server instance, shared across requests. */
export function getDb(): Db {
  g.__splitsmartDb ??= createPgDb(env().DATABASE_URL);
  return g.__splitsmartDb;
}

export const service = () => new SplitService(getDb());
