import { openDb } from "./db.js";
import { seed } from "./seed.js";

const db = openDb(process.env.DATABASE_PATH ?? "splitsmart.db");
console.log(seed(db) ? "Seeded. Sign in as asha@splitsmart.app / splitsmart" : "Demo data already present.");
