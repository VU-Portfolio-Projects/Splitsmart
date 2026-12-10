CREATE TABLE "demo_sandboxes" (
	"id" text PRIMARY KEY,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "expense_shares" (
	"expense_id" text,
	"user_id" text,
	"amount_paise" integer NOT NULL,
	CONSTRAINT "expense_shares_pkey" PRIMARY KEY("expense_id","user_id"),
	CONSTRAINT "share_not_negative" CHECK ("amount_paise" >= 0)
);
--> statement-breakpoint
CREATE TABLE "expenses" (
	"id" text PRIMARY KEY,
	"group_id" text NOT NULL,
	"paid_by" text NOT NULL,
	"description" text NOT NULL,
	"amount_paise" integer NOT NULL,
	"category" text NOT NULL,
	"split_type" text NOT NULL,
	"spent_on" date NOT NULL,
	"created_by" text NOT NULL,
	"recurring_id" text,
	"recurring_period" text,
	"idempotency_key" text,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "expenses_recurring_once" UNIQUE("recurring_id","recurring_period"),
	CONSTRAINT "expenses_idempotent" UNIQUE("created_by","idempotency_key"),
	CONSTRAINT "expense_amount_positive" CHECK ("amount_paise" > 0),
	CONSTRAINT "expense_split_type" CHECK ("split_type" IN ('equal', 'exact', 'shares'))
);
--> statement-breakpoint
CREATE TABLE "group_members" (
	"group_id" text,
	"user_id" text,
	"joined_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "group_members_pkey" PRIMARY KEY("group_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "groups" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"emoji" text DEFAULT '👥' NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recurring_bills" (
	"id" text PRIMARY KEY,
	"group_id" text NOT NULL,
	"description" text NOT NULL,
	"amount_paise" integer NOT NULL,
	"category" text NOT NULL,
	"paid_by" text NOT NULL,
	"split_user_ids" text[] NOT NULL,
	"day_of_month" integer NOT NULL,
	"start_period" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "recurring_amount_positive" CHECK ("amount_paise" > 0),
	CONSTRAINT "recurring_day_1_28" CHECK ("day_of_month" BETWEEN 1 AND 28),
	CONSTRAINT "recurring_start_period" CHECK ("start_period" ~ '^[0-9]{4}-[0-9]{2}$')
);
--> statement-breakpoint
CREATE TABLE "settlements" (
	"id" text PRIMARY KEY,
	"group_id" text NOT NULL,
	"from_user" text NOT NULL,
	"to_user" text NOT NULL,
	"amount_paise" integer NOT NULL,
	"method" text NOT NULL,
	"created_by" text NOT NULL,
	"idempotency_key" text,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "settlements_idempotent" UNIQUE("created_by","idempotency_key"),
	CONSTRAINT "settlement_amount_positive" CHECK ("amount_paise" > 0),
	CONSTRAINT "settlement_method" CHECK ("method" IN ('upi', 'cash')),
	CONSTRAINT "settlement_two_people" CHECK ("from_user" <> "to_user")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"upi_id" text,
	"password_hash" text NOT NULL,
	"demo_sandbox" text,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "demo_sandboxes_expiry" ON "demo_sandboxes" ("expires_at");--> statement-breakpoint
CREATE INDEX "demo_sandboxes_created" ON "demo_sandboxes" ("created_at");--> statement-breakpoint
CREATE INDEX "expense_shares_user" ON "expense_shares" ("user_id");--> statement-breakpoint
CREATE INDEX "expenses_group" ON "expenses" ("group_id","spent_on" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "group_members_user" ON "group_members" ("user_id");--> statement-breakpoint
CREATE INDEX "recurring_bills_active" ON "recurring_bills" ("group_id") WHERE "active";--> statement-breakpoint
CREATE INDEX "settlements_group" ON "settlements" ("group_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_real" ON "users" (lower("email")) WHERE "demo_sandbox" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_demo" ON "users" ("demo_sandbox",lower("email")) WHERE "demo_sandbox" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "expense_shares" ADD CONSTRAINT "expense_shares_expense_id_expenses_id_fkey" FOREIGN KEY ("expense_id") REFERENCES "expenses"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "expense_shares" ADD CONSTRAINT "expense_shares_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_group_id_groups_id_fkey" FOREIGN KEY ("group_id") REFERENCES "groups"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_paid_by_users_id_fkey" FOREIGN KEY ("paid_by") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_recurring_id_recurring_bills_id_fkey" FOREIGN KEY ("recurring_id") REFERENCES "recurring_bills"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "group_members" ADD CONSTRAINT "group_members_group_id_groups_id_fkey" FOREIGN KEY ("group_id") REFERENCES "groups"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "group_members" ADD CONSTRAINT "group_members_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "groups" ADD CONSTRAINT "groups_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "recurring_bills" ADD CONSTRAINT "recurring_bills_group_id_groups_id_fkey" FOREIGN KEY ("group_id") REFERENCES "groups"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "recurring_bills" ADD CONSTRAINT "recurring_bills_paid_by_users_id_fkey" FOREIGN KEY ("paid_by") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_group_id_groups_id_fkey" FOREIGN KEY ("group_id") REFERENCES "groups"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_from_user_users_id_fkey" FOREIGN KEY ("from_user") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_to_user_users_id_fkey" FOREIGN KEY ("to_user") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_demo_sandbox_demo_sandboxes_id_fkey" FOREIGN KEY ("demo_sandbox") REFERENCES "demo_sandboxes"("id") ON DELETE CASCADE;