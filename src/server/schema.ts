import { sql } from "drizzle-orm";
import { boolean, check, date, index, integer, pgTable, primaryKey, text, timestamp, unique, uniqueIndex } from "drizzle-orm/pg-core";

/**
 * SplitSmart's schema. Drizzle owns it and generates the SQL migrations in
 * drizzle/; the service queries it with hand-written, parameterised SQL.
 * Money is always whole paise in an integer column.
 */

// `clock_timestamp()`, not `now()`: rows written in one transaction keep their order
// (members of a new group, expenses of a seeded demo).
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().default(sql`clock_timestamp()`);

/** One private copy of the demo data per visitor. Deleting it deletes everything in it. */
export const demoSandboxes = pgTable(
  "demo_sandboxes",
  {
    id: text("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("demo_sandboxes_expiry").on(t.expiresAt), index("demo_sandboxes_created").on(t.createdAt)],
);

export const users = pgTable(
  "users",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    upiId: text("upi_id"),
    passwordHash: text("password_hash").notNull(),
    // Set for the people in a visitor's demo copy; NULL for real accounts.
    demoSandbox: text("demo_sandbox").references(() => demoSandboxes.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    // Real accounts have unique emails; every demo copy reuses the five demo emails.
    uniqueIndex("users_email_real").on(sql`lower(${t.email})`).where(sql`${t.demoSandbox} IS NULL`),
    uniqueIndex("users_email_demo").on(t.demoSandbox, sql`lower(${t.email})`).where(sql`${t.demoSandbox} IS NOT NULL`),
  ],
);

export const groups = pgTable("groups", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  emoji: text("emoji").notNull().default("👥"),
  createdBy: text("created_by")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
});

export const groupMembers = pgTable(
  "group_members",
  {
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.userId] }), index("group_members_user").on(t.userId)],
);

export const recurringBills = pgTable(
  "recurring_bills",
  {
    id: text("id").primaryKey(),
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    description: text("description").notNull(),
    amountPaise: integer("amount_paise").notNull(),
    category: text("category").notNull(),
    paidBy: text("paid_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // Split equally between these people.
    splitUserIds: text("split_user_ids").array().notNull(),
    dayOfMonth: integer("day_of_month").notNull(),
    startPeriod: text("start_period").notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    check("recurring_amount_positive", sql`${t.amountPaise} > 0`),
    check("recurring_day_1_28", sql`${t.dayOfMonth} BETWEEN 1 AND 28`),
    check("recurring_start_period", sql`${t.startPeriod} ~ '^[0-9]{4}-[0-9]{2}$'`),
    index("recurring_bills_active").on(t.groupId).where(sql`${t.active}`),
  ],
);

export const expenses = pgTable(
  "expenses",
  {
    id: text("id").primaryKey(),
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    paidBy: text("paid_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    description: text("description").notNull(),
    amountPaise: integer("amount_paise").notNull(),
    category: text("category").notNull(),
    splitType: text("split_type").notNull(),
    spentOn: date("spent_on", { mode: "string" }).notNull(),
    createdBy: text("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    recurringId: text("recurring_id").references(() => recurringBills.id, { onDelete: "set null" }),
    recurringPeriod: text("recurring_period"),
    idempotencyKey: text("idempotency_key"),
    createdAt: createdAt(),
  },
  (t) => [
    check("expense_amount_positive", sql`${t.amountPaise} > 0`),
    check("expense_split_type", sql`${t.splitType} IN ('equal', 'exact', 'shares')`),
    // A monthly bill is added at most once per month, however many requests race.
    unique("expenses_recurring_once").on(t.recurringId, t.recurringPeriod),
    unique("expenses_idempotent").on(t.createdBy, t.idempotencyKey),
    index("expenses_group").on(t.groupId, t.spentOn.desc()),
  ],
);

export const expenseShares = pgTable(
  "expense_shares",
  {
    expenseId: text("expense_id")
      .notNull()
      .references(() => expenses.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    amountPaise: integer("amount_paise").notNull(),
  },
  (t) => [primaryKey({ columns: [t.expenseId, t.userId] }), check("share_not_negative", sql`${t.amountPaise} >= 0`), index("expense_shares_user").on(t.userId)],
);

export const settlements = pgTable(
  "settlements",
  {
    id: text("id").primaryKey(),
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    fromUser: text("from_user")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    toUser: text("to_user")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    amountPaise: integer("amount_paise").notNull(),
    method: text("method").notNull(),
    createdBy: text("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    idempotencyKey: text("idempotency_key"),
    createdAt: createdAt(),
  },
  (t) => [
    check("settlement_amount_positive", sql`${t.amountPaise} > 0`),
    check("settlement_method", sql`${t.method} IN ('upi', 'cash')`),
    check("settlement_two_people", sql`${t.fromUser} <> ${t.toUser}`),
    unique("settlements_idempotent").on(t.createdBy, t.idempotencyKey),
    index("settlements_group").on(t.groupId, t.createdAt.desc()),
  ],
);
