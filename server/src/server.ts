import { buildApp } from "./app.js";
import { openDb } from "./db.js";
import { seed } from "./seed.js";

const db = openDb(process.env.DATABASE_PATH ?? "splitsmart.db");
if (process.env.SEED_DEMO !== "false" && seed(db)) console.log("Seeded demo data. Sign in as asha@splitsmart.app / splitsmart");

const secret = process.env.JWT_SECRET ?? "dev-only-secret-change-me";
if (secret === "dev-only-secret-change-me" && process.env.NODE_ENV === "production") throw new Error("Set JWT_SECRET in production.");

const { app } = buildApp({
  db,
  jwtSecret: secret,
  corsOrigins: process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(",") : true,
  logger: true,
});
await app.listen({ port: Number(process.env.PORT ?? 4500), host: process.env.HOST ?? "0.0.0.0" });
