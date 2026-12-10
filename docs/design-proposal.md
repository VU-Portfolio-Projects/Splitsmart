# SplitSmart: design proposal and Vercel plan

Written for the owner before the deploy (2026-12-11). It covers where the app stood, what changed and why, how it
runs on Vercel, and what is left for you to decide. Everything under "Proposed design" is built; this document now
describes the app as it is.

## 1. Where it stood

The app moved here as an Expo (React Native) client in `app/` and a Fastify + `node:sqlite` API in `server/`. I ran
both (API on port 4500, the Expo web export served locally) and read all of the code.

**What worked well**

- The money core is excellent and was kept unchanged: whole paise everywhere, largest-remainder splitting, greedy
  settle-up with exact pairs first, UPI deep links, recurring bills keyed by month. 14 domain tests, including
  property tests over thousands of random groups.
- Idempotency keys on expenses and settlements, an overpayment guard, "only the payer or payee can record a payment".
- A clear visual identity: jade for money coming back, coral for money owed, marigold only for settling up, and every
  balance also in words.

**What was weak**

| Area | Evidence |
|---|---|
| Features the docs promised but the app couldn't do | The API had endpoints for adding members, setting up and stopping monthly bills, deleting expenses and creating an account, but no screen used them. The README said "monthly bills are added automatically"; there was no way to create one. |
| Demo data went stale | Group and expense names were fixed ("Goa, September", "September rent") while dates were relative to today, so in December the "Goa, September" trip showed November dates. |
| Desktop | At 1440px the app was a 560px phone column in the middle of the screen, a tab bar stretched across the full width, and the "Add expense" button floating at the far right edge, 300px away from the content it acts on. |
| Phone | At 360px the member strip scrolled sideways with no hint, so the fifth person (Priya, who owes the most) was off screen. The floating "Add expense" button covered the last visible expense. |
| Accessibility | Faint text (`#7A8B85` on `#EEF3F1`, about 3.2:1) was used for real text such as inactive tab labels and "not involved", below the 4.5:1 AA minimum. On the web build, labels were deliberately turned off (`accessible={Platform.OS !== "web"}`), so screen readers lost the balance summaries. No dark mode. |
| Brand | The app icon was Expo's default placeholder (a blue chevron on a grid), not the jade and marigold logo the case study describes. |
| Hosting | `node:sqlite` writes a file next to the server; that cannot persist on Vercel. One long-running Fastify process, no deployment config, one shared demo account that every visitor would edit. |
| Docs | Honest about the maths, but described features that had no UI and a web build that "copies the UPI link instead of opening it" as if that were a feature. |

## 2. Owner decision: Expo replaced by Next.js

You asked for every app to be on Next.js, so SplitSmart is now one Next.js 16 App Router app. What that means:

- **Kept:** every feature, the domain code (moved to `src/lib/domain`, byte-for-byte the same logic) and its
  property-based tests, the idempotency and overpayment rules, the visual identity.
- **Replaced:** the Fastify JSON API became Server Components (reads) and Server Actions (writes); the bearer token
  became a signed, http-only session cookie; SQLite became Postgres.
- **Lost:** native iOS and Android builds through Expo. In their place SplitSmart is an installable web app (manifest,
  icons, a service worker with an offline page). On a phone browser the "Pay with UPI" button is a real `upi://pay`
  link, so Android opens the UPI app chooser with payee, amount and note filled in. This is better than the old web
  build, which could only copy the link. On iPhone, `upi://` links open only if a UPI app has claimed the scheme (Google
  Pay and PhonePe usually do); "Copy UPI ID" is the fallback, and that is said plainly in the UI.
- **Gained:** desktop gets a QR code for each payment you owe, to scan with your phone's UPI app. A desktop browser
  cannot open UPI apps, so on a wide screen with a mouse the link button is replaced by the QR code.

## 3. Proposed design (built)

### Direction

"Money between friends, not a bank" stays the brief. Calm mint-grey paper, deep jade, one marigold action.

- **Type:** Bricolage Grotesque as a variable font with its width and optical-size axes. Big balances use a condensed,
  extra-bold cut (`.figure`: weight 800, width 88%, tabular numerals) so "₹1,160.00" reads as one shape. All amounts
  everywhere use tabular numerals so columns line up to the paisa.
- **Colour:** the same roles, now as tokens with a dark theme that follows the system setting. Faint text darkened to
  `#5D6E68` (AA on the background); dark mode uses lighter jade `#5FD0AD` and coral `#FF9A85` so both pass AA on the
  dark surfaces. Marigold still appears only on settle-up actions and the demo banner.
- **Logo:** two half-circles, white and marigold, on jade. Rendered to the favicon, Apple touch icon and PWA icons
  (`scripts/icons.mjs`).
- **Motion:** two moments only. Group cards rise in on the groups page, and the settle-up graph cross-fades between
  "Before" and "Simplified". Both are switched off by `prefers-reduced-motion`.

### Layout

- **Phone (360px and up):** bottom tab bar (Groups, This month, You) with safe-area padding. On a group, the
  "Add an expense" button sits in a bar above the tab bar instead of floating over the list. Order is: your balance and
  the settle-up button, then the history, then everyone's balances.
- **Desktop (1024px and up):** a sidebar with the logo, navigation and every group with your balance in it, so you can
  jump between groups. A group is two columns: history on the left; your balance, settle-up, "Add an expense" and
  everyone's balances on the right. Settle-up puts the graph on the left and the payments on the right.

### Key screens and what changed

| Screen | Change and why |
|---|---|
| Landing | Headline and three proof points (₹333.34, 10 → 4, one tap) with the settle graph as the illustration. One primary action, "Try the demo as Asha". Sign in and "Create an account" sit below it (creating an account existed in the API but had no screen). |
| Groups | Owed and owe totals, then group cards. Long names are shortened with an ellipsis instead of pushing the balance off a 360px screen; on the group page itself, long expense names wrap to two lines. |
| Group | "Who's up, who's down": every member on a diverging bar (right and jade when owed, left and coral when they owe) with the signed amount in words for screen readers. Everyone is visible; nothing hides in a sideways scroller. "Add someone" by email. Each expense has a category icon and a quiet "Remove" that asks for confirmation. Tabs (Expenses, Payments, Monthly bills) are real links, so the back button and screen readers understand them. |
| Add an expense | A big amount field, a date (it used to be always "today"), category and payer chips, three split modes, and the **split bar**: a stacked bar of each person's slice that moves as you type. The preview now runs in the browser with the same domain functions the server saves with, so it is instant and still exact; the server recomputes on save. |
| Settle up | Your own payment first, then payments to you, then everyone else's. UPI link on phones, QR code on desktop, "Copy UPI ID", and "I've paid" / "X paid me". |
| Monthly bills | New form: name, amount, day 1–28, category, payer, who it is split between. Each bill shows its next date and has a "Stop" button. |
| This month | Your share, change against last month, a day-by-day bar chart and a category breakdown with percentages. Previous and next month are links. |
| You | UPI ID, install instructions for Android and iPhone, the demo person switcher, sign out ("Leave the demo" in the demo). |

### Accessibility and mobile

Every control is at least 44px tall; chips and segmented controls are real radio buttons and checkboxes; focus rings
are visible in both themes; balances always carry words as well as colour; charts and the graph have text
alternatives; a skip link jumps to content. An automated axe check (WCAG 2.1 AA rules) runs in the browser tests on the
landing, groups, group, settle-up and month screens, in light and dark, and passes.

## 4. The public demo

Shared demo accounts on a public site break the moment two visitors settle the same debt. I chose a **private copy
per visitor**:

- "Try the demo" (or signing in with any of the five demo emails and the password `splitsmart`, which keeps the old
  README logins working) creates a fresh copy of Asha, Rohan, Priya, Kabir and Meera with their three groups. Group
  names and dates are generated from today, so "Goa, November" happened in November.
- People in a copy can only find each other: adding `rohan@splitsmart.app` to a group finds your Rohan, never another
  visitor's, and real accounts can never see demo people. This is enforced in SQL, not in the UI.
- A "You are" switcher lets you become Kabir to record "Asha paid me", which replaces "sign in as the other side".
- Copies expire after 48 hours (the session ends at the same time) and the daily schedule deletes them; one delete on
  `demo_sandboxes` cascades to everything in it.
- A brake of 300 new copies per hour across all visitors stops the free database filling up if someone scripts the
  button. Creating a copy is about a hundred inserts in one transaction.

A nightly reset of shared accounts was the alternative. It is simpler, but visitors would see each other's changes all
day, and a half-settled group is a confusing first impression.

## 5. Hosting on Vercel

| Before | On Vercel |
|---|---|
| `node:sqlite` file | Neon Postgres (`splitsmart-db`, Singapore), reached with `pg` through one small pool per instance, `attachDatabasePool` from `@vercel/functions`. Drizzle owns the schema and generates the migrations in `drizzle/`; the service keeps its hand-written, parameterised SQL. |
| SQLite's single writer made races impossible | Real concurrency, handled in the database: unique keys make a racing retry of "Add expense" a replay, a `(bill, month)` unique key makes recurring bills add once however many requests race, and settling up locks the group row (`SELECT … FOR UPDATE`) so two "I've paid" taps can't both pass the overpayment check. Tests cover each case. |
| Fastify process on port 4500 | Server Components and Server Actions in the same Next.js deployment, region `sin1` next to the database. One project, one deployment. |
| Recurring bills added "when the group is opened" | Still added on read (group list, group page, month summary), so balances are always current. Plus a **daily Vercel schedule** at 00:30 India time (`daily` in `vercel.json`, a private function using `handleSchedule`) that catches up groups nobody opened and deletes expired demo copies. Both are idempotent. Bills fall due on the Indian calendar day, not the UTC one. Hobby schedules run within a 15-minute window, which is fine for a daily job. |
| Bearer tokens in AsyncStorage | Signed, http-only, `SameSite=Lax`, `Secure` cookie (HS256, `SESSION_SECRET`): 30 days for real accounts, 48 hours for demo copies. |

Nothing in the app needs more than Vercel Hobby and Neon's free tier.

## 6. Out of scope

- Native app-store builds. The installable web app replaces them (owner decision above).
- Inviting people who don't have an account yet, and email of any kind (no mail provider is set up).
- Editing an expense (you can remove and re-add it), group currencies, receipt scanning.
- Password reset. Accounts are email and password only.
- A manual light/dark switch; the theme follows the system.
- Rate limiting sign-in attempts. Vercel Firewall rules can add this without code if the site attracts abuse.

## 7. Decisions for the owner

| Decision | Assumption I used |
|---|---|
| Demo model: private copy per visitor, or nightly reset of shared accounts | Private copy per visitor, 48 hours, 300 new copies an hour at most. |
| Should the five demo emails still sign in? | Yes: they open a fresh private copy as that person, so old links and the README keep working. |
| Open sign-up on the public site | Left open: anyone can create a real account. Real accounts are never deleted by the daily job. Say if you want sign-up closed. |
| Daily job time | 00:30 India time, so a bill due "on the 5th" is added in the first minutes of the 5th even for groups nobody opens. |
| iPhone UPI behaviour | Accepted as is, with "Copy UPI ID" as the fallback. |

## 8. Deploy steps

Status on 2026-12-11: steps 1 to 4, 6 and 7 are done. The production deployment is live at
`splitsmart-brown.vercel.app` (the project's generated address), Neon is migrated, the `daily` schedule is active,
the project is not connected to Git, and the browser suite passes against it (10 passed; the account-creation test
and the phone-only test are skipped there by design). Step 5, attaching `splitsmart-upi.vercel.app`, was refused by a
permission check on this machine and is left for the coordinator; after it, run step 6 again.

1. Local checks against the production build: `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm build`, then
   `pnpm test:e2e` (starts `next start -p 3108`, which reads `.env.production.local`, the local Docker database).
2. `npx vercel env add SESSION_SECRET production` (then `preview`, `development`) with a fresh 32-byte value. Neon's
   `DATABASE_URL` and `DATABASE_URL_UNPOOLED` are already set by the integration.
3. `npx vercel env pull .env.local --yes`, then migrate Neon once from the laptop:
   `node --env-file=.env.local node_modules/drizzle-kit/bin.cjs migrate`.
4. `npx vercel deploy --prod` (once).
5. `npx vercel domains add splitsmart-upi.vercel.app splitsmart`, and check that the project's domains have no
   `-git-main-` entry (the project must stay disconnected from GitHub).
6. `pnpm test:live` (the Playwright suite against `https://splitsmart-upi.vercel.app`). The test that creates a real
   account skips itself on live runs, so reruns never leave accounts in production.
7. In the Vercel dashboard, Schedules should list `daily` as active in production.
