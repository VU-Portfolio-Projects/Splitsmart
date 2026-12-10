import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import type { Db } from "./db";
import { createDemoSandbox, DEMO_PASSWORD, demoPersonByEmail, deleteExpiredSandboxes, type DemoKey } from "./demo";
import { HttpError, SplitService, type UserPublic } from "./service";

export function hashPassword(pw: string): string {
  const salt = randomBytes(16);
  return `${salt.toString("base64url")}.${scryptSync(pw, salt, 32).toString("base64url")}`;
}

export function checkPassword(pw: string, stored: string): boolean {
  const [salt, hash] = stored.split(".");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "base64url");
  return timingSafeEqual(scryptSync(pw, Buffer.from(salt, "base64url"), expected.length), expected);
}

export interface SessionUser extends UserPublic {
  /** Present when this person lives in a visitor's private demo copy. */
  demo: { expiresAt: string; people: Array<{ id: string; name: string }> } | null;
}

/** The signed-in person, or null if the account (or its demo copy) no longer exists. */
export async function sessionUser(db: Db, userId: string, now = new Date()): Promise<SessionUser | null> {
  const u = (
    await db.query<{ id: string; name: string; email: string; upi_id: string | null; demo_sandbox: string | null; expires_at: Date | null }>(
      `SELECT u.id, u.name, u.email, u.upi_id, u.demo_sandbox, d.expires_at
         FROM users u LEFT JOIN demo_sandboxes d ON d.id = u.demo_sandbox WHERE u.id = $1`,
      [userId],
    )
  ).rows[0];
  if (!u) return null;
  const base = { id: u.id, name: u.name, email: u.email, upiId: u.upi_id };
  if (!u.demo_sandbox) return { ...base, demo: null };
  if (u.expires_at && u.expires_at < now) return null;
  const people = (await db.query<{ id: string; name: string }>("SELECT id, name FROM users WHERE demo_sandbox = $1 ORDER BY created_at", [u.demo_sandbox])).rows;
  return { ...base, demo: { expiresAt: u.expires_at!.toISOString(), people } };
}

export async function register(db: Db, input: { name: string; email: string; password: string }): Promise<string> {
  const email = input.email.trim().toLowerCase();
  if (demoPersonByEmail(email)) throw new HttpError(409, "email_taken", "That email belongs to the demo. Use your own email.");
  const id = randomUUID();
  const r = await db.query(
    "INSERT INTO users (id, name, email, password_hash) VALUES ($1,$2,$3,$4) ON CONFLICT (lower(email)) WHERE demo_sandbox IS NULL DO NOTHING",
    [id, input.name.trim(), email, hashPassword(input.password)],
  );
  if (!r.rowCount) throw new HttpError(409, "email_taken", "That email already has an account. Sign in instead.");
  return id;
}

/**
 * Signs in. The five demo emails with the demo password open a fresh private
 * demo copy as that person, so the shared logins in the README keep working
 * without anyone sharing data.
 */
export async function login(db: Db, emailRaw: string, password: string, now = new Date()): Promise<string> {
  const email = emailRaw.trim().toLowerCase();
  const demoPerson = demoPersonByEmail(email);
  if (demoPerson && password === DEMO_PASSWORD) return startDemo(db, demoPerson.key, now);
  const u = (await db.query<{ id: string; password_hash: string }>("SELECT id, password_hash FROM users WHERE lower(email) = $1 AND demo_sandbox IS NULL", [email])).rows[0];
  if (!u || !checkPassword(password, u.password_hash)) throw new HttpError(401, "invalid_credentials", "That email and password don't match.");
  return u.id;
}

export async function startDemo(db: Db, as: DemoKey = "asha", now = new Date()): Promise<string> {
  const { ids } = await createDemoSandbox(db, now);
  return ids[as];
}

/** In a demo copy, become another of its people (to record "Asha paid me" as Kabir, say). */
export async function switchDemoPerson(db: Db, fromUserId: string, toUserId: string): Promise<string> {
  const r = await db.query(
    "SELECT 1 FROM users a JOIN users b ON a.demo_sandbox = b.demo_sandbox WHERE a.id = $1 AND b.id = $2 AND a.demo_sandbox IS NOT NULL",
    [fromUserId, toUserId],
  );
  if (!r.rowCount) throw new HttpError(403, "forbidden", "You can only switch between people in your own demo.");
  return toUserId;
}

/**
 * The daily schedule: add monthly bills that came due (for groups nobody has
 * opened) and delete expired demo copies. Idempotent; safe to run twice.
 */
export async function runDaily(db: Db, now = new Date()) {
  const billsAdded = await new SplitService(db, () => now).materializeAllRecurring();
  const demosDeleted = await deleteExpiredSandboxes(db, now);
  return { billsAdded, demosDeleted };
}
