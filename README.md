# SplitSmart

Split shared costs with flatmates, friends and trips exactly to the paisa, then settle up over UPI in as few payments
as possible.

**Live demo:** [splitsmart-upi.vercel.app](https://splitsmart-upi.vercel.app) (deploying soon). Press "Try the demo"
for your own private copy of a flat, a Goa trip and office lunches.

A Next.js app that works as an installable mobile web app and on the desktop, with Postgres on Neon and hosting on
Vercel.

| Your groups (phone) | A group (desktop) | Settle up (desktop) |
|---|---|---|
| ![Groups on a phone](docs/images/groups-360-light.png) | ![A group on a desktop](docs/images/group-1440-light.png) | ![Settle up with a UPI QR code](docs/images/settle-1440-light.png) |

## What it does

- **Groups** for a flat, a trip or office lunches. Every balance says what it means in words ("you owe", "you're
  owed"), not just in colour, and each group shows who's up and who's down on one bar per person.
- **Expenses split three ways:** equally, by exact amounts, or by shares (2:1:1). The form previews each person's exact
  share as you type, and the split always adds up to the total: ₹1,000 three ways is ₹333.34 + ₹333.33 + ₹333.33.
- **Settle up in fewer payments.** SplitSmart nets everyone's debts and plans the fewest transfers it can. The demo's
  Goa trip goes from 10 payments to 4, and a graph cross-fades between the two.
- **Pay with UPI.** On a phone, one tap opens your UPI app with the payee, amount and note filled in. On a desktop you
  get a QR code to scan instead. SplitSmart never touches the money; either side confirms with "I've paid".
- **Monthly bills** like rent or Wi-Fi are set up once and added on their day each month. If nobody opens the app for a
  while, the missed months are added too, exactly once each.
- **This month:** your share of spending across all groups, by category and by day, compared with last month.
- **Light and dark**, following your system setting. Installable to the home screen on Android and iPhone.

## The demo

"Try the demo" creates a private copy of five people and three groups just for you. Change anything; nobody else sees
it, and it's deleted after 48 hours. Use "You are" to switch to another person (for example, become Kabir to record
"Asha paid me").

The old shared logins still work and also open a private copy: `asha@splitsmart.app` / `splitsmart` (or `rohan@`,
`priya@`, `kabir@`, `meera@`). You can also create a real account.

## Run it locally

Needs Node 22+, pnpm and Docker.

```bash
pnpm install
docker run -d --name splitsmart-pg -e POSTGRES_PASSWORD=local -e POSTGRES_DB=splitsmart \
  -p 127.0.0.1:5448:5432 --restart unless-stopped postgres:17-alpine
cp .env.example .env.development.local     # and set SESSION_SECRET (32+ random characters)
DATABASE_URL=postgres://postgres:local@127.0.0.1:5448/splitsmart pnpm db:migrate
pnpm dev                                   # http://localhost:3000
```

## Tests

```bash
pnpm test:unit     # 40 tests: money, settling, UPI, recurring bills, the service on Postgres, accounts, the demo
pnpm build && pnpm test:e2e   # 11 browser tests against the production build, desktop and 360px phone
```

The splitting and settling tests are property-based: thousands of random groups check that no paisa is ever lost,
that every plan leaves everyone exactly even, and that it never takes more than n−1 payments. The service tests run
on PGlite (Postgres in-process) with the real migrations, including races: two retries of the same expense and two
taps on "I've paid" at once. The browser suite covers the main flow, monthly bills, groups, accounts, installability,
an automated accessibility check in light and dark, and a check that fails if the production build ships unstyled.

## How it's built

```
src/lib/domain/   Pure money logic: paise splitting, settle-up, UPI links, recurring dates. No framework code.
src/server/       Postgres service (hand-written SQL), Drizzle schema, accounts, the demo copies, session cookie.
src/app/          Next.js App Router: Server Components read, Server Actions write. api/daily is the schedule.
drizzle/          SQL migrations, applied with `pnpm db:migrate`.
tests/, e2e/      Vitest (unit and service) and Playwright (browser).
```

- **Next.js 16** (App Router), React 19, Tailwind CSS 4, Bricolage Grotesque.
- **Neon Postgres** through `pg`, schema and migrations by Drizzle.
- **Vercel** in `sin1`, next to the database. A daily Vercel schedule catches up monthly bills for groups nobody opened
  and deletes expired demo copies; bills are also added whenever a group is read.

## Honest limits

- No native app-store apps: it's an installable web app. On iPhone, the `upi://` link only opens if a UPI app has
  claimed it; "Copy UPI ID" is the fallback.
- People must have an account before you add them to a group; there are no email invitations or password resets.
- Expenses can be removed and re-added but not edited.

Read the [case study](docs/case-study.md) for the design and engineering decisions, and the
[design proposal](docs/design-proposal.md) for the move to Next.js and Vercel.
