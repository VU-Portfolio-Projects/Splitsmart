import cors from "@fastify/cors";
import Fastify, { type FastifyRequest } from "fastify";
import { SignJWT, jwtVerify } from "jose";
import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { Db } from "./db.js";
import { CATEGORIES, HttpError, SplitService } from "./service.js";

declare module "fastify" {
  interface FastifyRequest {
    userId?: string;
  }
}

export function hashPassword(pw: string): string {
  const salt = randomBytes(16);
  return `${salt.toString("base64url")}.${scryptSync(pw, salt, 32).toString("base64url")}`;
}
function checkPassword(pw: string, stored: string): boolean {
  const [salt, hash] = stored.split(".");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "base64url");
  return timingSafeEqual(scryptSync(pw, Buffer.from(salt, "base64url"), expected.length), expected);
}

const paise = z.number().int().positive().max(10_00_00_000, "That's more than ₹1 crore.");
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a YYYY-MM-DD date.");
const Split = z.discriminatedUnion("type", [
  z.object({ type: z.literal("equal"), userIds: z.array(z.string()).min(1) }),
  z.object({ type: z.literal("exact"), amounts: z.record(z.number().int().nonnegative()) }),
  z.object({ type: z.literal("shares"), shares: z.record(z.number().nonnegative()) }),
]);
const Expense = z.object({
  description: z.string().trim().min(1, "Describe the expense.").max(80),
  amountPaise: paise,
  category: z.enum(CATEGORIES),
  paidBy: z.string(),
  spentOn: isoDate,
  split: Split,
});

function parse<T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> {
  const r = schema.safeParse(body);
  if (!r.success) throw new HttpError(400, "invalid_request", r.error.issues[0]?.message ?? "Invalid request.");
  return r.data;
}

export interface AppOptions {
  db: Db;
  jwtSecret: string;
  corsOrigins?: string[] | true;
  now?: () => Date;
  logger?: boolean;
}

export function buildApp({ db, jwtSecret, corsOrigins = true, now, logger = false }: AppOptions) {
  const app = Fastify({ logger });
  const svc = new SplitService(db, now);
  const key = new TextEncoder().encode(jwtSecret);
  app.register(cors, { origin: corsOrigins });

  const sign = (userId: string) => new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setSubject(userId).setIssuedAt().setExpirationTime("30d").sign(key);
  const auth = async (req: FastifyRequest) => {
    const h = req.headers.authorization;
    if (!h?.startsWith("Bearer ")) throw new HttpError(401, "unauthenticated", "Sign in to continue.");
    try {
      const { payload } = await jwtVerify(h.slice(7), key, { algorithms: ["HS256"] });
      req.userId = payload.sub!;
    } catch {
      throw new HttpError(401, "unauthenticated", "Your session has ended. Sign in again.");
    }
  };
  const idem = (req: FastifyRequest) => {
    const k = req.headers["idempotency-key"];
    return typeof k === "string" && k.length >= 8 && k.length <= 100 ? k : null;
  };

  app.setErrorHandler((err: Error & { statusCode?: number; code?: string }, req, reply) => {
    if (err instanceof HttpError) return reply.code(err.statusCode).send({ error: { code: err.code, message: err.message } });
    if (err.statusCode && err.statusCode < 500) return reply.code(err.statusCode).send({ error: { code: "invalid_request", message: err.message } });
    req.log.error(err);
    return reply.code(500).send({ error: { code: "internal_error", message: "Something went wrong on our side. Try again." } });
  });

  app.get("/health", async () => ({ ok: true }));

  app.post("/auth/register", async (req, reply) => {
    const b = parse(
      z.object({ name: z.string().trim().min(1).max(60), email: z.string().trim().toLowerCase().email(), password: z.string().min(8, "Use at least 8 characters.") }),
      req.body,
    );
    if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(b.email)) throw new HttpError(409, "email_taken", "That email already has an account. Sign in instead.");
    const id = randomUUID();
    db.prepare("INSERT INTO users (id, name, email, password_hash) VALUES (?,?,?,?)").run(id, b.name, b.email, hashPassword(b.password));
    return reply.code(201).send({ token: await sign(id), user: svc.user(id) });
  });

  app.post("/auth/login", async (req) => {
    const b = parse(z.object({ email: z.string().trim().toLowerCase(), password: z.string() }), req.body);
    const u = db.prepare("SELECT id, password_hash FROM users WHERE email = ?").get(b.email) as { id: string; password_hash: string } | undefined;
    if (!u || !checkPassword(b.password, u.password_hash)) throw new HttpError(401, "invalid_credentials", "That email and password don't match.");
    return { token: await sign(u.id), user: svc.user(u.id) };
  });

  app.get("/me", { preHandler: auth }, async (req) => svc.user(req.userId!));
  app.patch("/me", { preHandler: auth }, async (req) => {
    const b = parse(z.object({ upiId: z.string().trim().nullable() }), req.body);
    return svc.updateUpi(req.userId!, b.upiId || null);
  });

  app.get("/groups", { preHandler: auth }, async (req) => {
    const groups = svc.listGroups(req.userId!);
    const owed = groups.reduce((a, g) => a + Math.max(g.myBalancePaise, 0), 0);
    const owe = groups.reduce((a, g) => a + Math.max(-g.myBalancePaise, 0), 0);
    return { groups, totals: { youAreOwedPaise: owed, youOwePaise: owe } };
  });

  app.post("/groups", { preHandler: auth }, async (req, reply) => {
    const b = parse(z.object({ name: z.string().trim().min(1).max(40), emoji: z.string().max(8).default("👥"), memberEmails: z.array(z.string().email()).max(30).default([]) }), req.body);
    return reply.code(201).send(svc.createGroup(req.userId!, b.name, b.emoji, b.memberEmails));
  });

  app.get<{ Params: { id: string } }>("/groups/:id", { preHandler: auth }, async (req) => svc.groupDetail(req.params.id, req.userId!));

  app.post<{ Params: { id: string } }>("/groups/:id/members", { preHandler: auth }, async (req) => {
    svc.assertMember(req.params.id, req.userId!);
    const b = parse(z.object({ email: z.string().email("Enter a full email address.") }), req.body);
    svc.addMemberByEmail(req.params.id, b.email);
    return svc.groupDetail(req.params.id, req.userId!);
  });

  app.post<{ Params: { id: string } }>("/groups/:id/expenses", { preHandler: auth }, async (req, reply) => {
    const b = parse(Expense, req.body);
    const r = svc.addExpense(req.params.id, req.userId!, b, idem(req));
    return reply.code(r.replayed ? 200 : 201).send({ ...r, group: svc.groupDetail(req.params.id, req.userId!) });
  });

  // Preview the exact split before saving, so the form can show "₹333.34, ₹333.33, ₹333.33".
  app.post<{ Params: { id: string } }>("/groups/:id/split-preview", { preHandler: auth }, async (req) => {
    svc.assertMember(req.params.id, req.userId!);
    const b = parse(z.object({ amountPaise: paise, split: Split }), req.body);
    return { shares: svc.computeShares(req.params.id, b.amountPaise, b.split) };
  });

  app.delete<{ Params: { id: string; expenseId: string } }>("/groups/:id/expenses/:expenseId", { preHandler: auth }, async (req, reply) => {
    svc.deleteExpense(req.params.id, req.userId!, req.params.expenseId);
    return reply.code(204).send();
  });

  app.post<{ Params: { id: string } }>("/groups/:id/settlements", { preHandler: auth }, async (req, reply) => {
    const b = parse(z.object({ from: z.string(), to: z.string(), amountPaise: paise, method: z.enum(["upi", "cash"]) }), req.body);
    const r = svc.recordSettlement(req.params.id, req.userId!, b, idem(req));
    return reply.code(r.replayed ? 200 : 201).send({ ...r, group: svc.groupDetail(req.params.id, req.userId!) });
  });

  app.post<{ Params: { id: string } }>("/groups/:id/recurring", { preHandler: auth }, async (req, reply) => {
    const b = parse(
      z.object({
        description: z.string().trim().min(1).max(80),
        amountPaise: paise,
        category: z.enum(CATEGORIES),
        paidBy: z.string(),
        userIds: z.array(z.string()).min(1),
        dayOfMonth: z.number().int().min(1).max(28, "Pick a day from 1 to 28 so it happens every month."),
      }),
      req.body,
    );
    svc.addRecurring(req.params.id, req.userId!, b);
    return reply.code(201).send(svc.groupDetail(req.params.id, req.userId!));
  });

  app.delete<{ Params: { id: string; billId: string } }>("/groups/:id/recurring/:billId", { preHandler: auth }, async (req) => {
    svc.stopRecurring(req.params.id, req.userId!, req.params.billId);
    return svc.groupDetail(req.params.id, req.userId!);
  });

  app.get<{ Querystring: { month?: string } }>("/summary", { preHandler: auth }, async (req) => {
    const today = (now ?? (() => new Date()))();
    const month = /^\d{4}-\d{2}$/.test(req.query.month ?? "") ? req.query.month! : today.toISOString().slice(0, 7);
    return svc.summary(req.userId!, month);
  });

  return { app, svc };
}
