# SplitSmart: splitting money without the awkward reminders

**Role:** product designer and engineer. **Platform:** installable web app for phones and desktop. **Stack:** Next.js
16, React 19, Tailwind CSS 4, Postgres (Neon), Vercel.

## The problem

Three flatmates in Bengaluru share rent, electricity, groceries and a Wi-Fi bill. Every month someone keeps a
spreadsheet, someone forgets to pay, and someone ends up chasing ₹312 over WhatsApp. Splitting apps exist. I designed
around three problems they leave open:

1. **Rounding.** "It said I owe ₹333.33 but the total was ₹1,000." Small mismatches make people distrust the whole
   ledger.
2. **Too many payments.** After a trip with five friends, everyone owes everyone. Ten small UPI transfers feel like
   admin.
3. **The ask.** Reminding a friend to pay is the uncomfortable part, so people don't, and balances drift for months.

## Who it's for

- **Flatmates** with recurring bills and one person who always pays the landlord.
- **Trip groups** with a burst of shared spending and a messy settle-up at the end.
- **Colleagues** splitting lunches, small and frequent.

The primary job: *know what I owe, pay it in one tap, and never argue about the numbers.*

## Decisions

### Exact to the paisa, and visible

All money is stored as whole paise. Splits use the largest-remainder method: everyone gets their exact share rounded
down, and the leftover paise go one at a time to whoever was rounded down most, with ties going to the first person
listed. The total always matches.

The design decision was to **show** this rather than hide it. As you type an amount, the form shows ₹333.34, ₹333.33,
₹333.33 and a split bar with each person's slice. The preview runs in the browser with the same functions the server
saves with, so it is instant and what you see is exactly what gets saved. When a split doesn't divide evenly, one line
explains where the extra paisa went. For "by amount" splits, the form says "₹200.00 left to assign" in place of a
generic error.

![Add an expense on a phone](images/add-360-light.png)

### Fewer payments, shown as a picture

Settling up nets everyone to one balance, then matches the person owed most with the person who owes most until
everyone is even. Exact matches are paired first, because one payment then clears two people. The absolute minimum is
NP-hard, but this greedy approach never needs more than n−1 payments for n people, and property tests check that bound
on thousands of random groups.

"4 payments instead of 10" is abstract, so the settle-up screen draws the group as a circle of people with arrows for
who pays whom, and a toggle cross-fades between the tangled "Before" and the simplified plan. It's one of only two
animated moments in the app, and it explains the feature without copy.

### Make the ask unnecessary

The app never sends reminders. It removes the reasons people put off paying:

- If the person you owe has a UPI ID, the settle-up card shows **Pay ₹1,160.00 with UPI**. On a phone it opens the UPI
  app through a standard `upi://pay` link with the amount and a note filled in. On a desktop, where no UPI app exists,
  the same link is shown as a QR code to scan with your phone.
- SplitSmart never moves money. After paying, the person taps **I've paid**. Either side of a payment can record it,
  and nobody else can.
- You can't record paying more than you owe, which stops typos creating new debts. Two quick taps on "I've paid" can't
  record it twice: the database locks the group while it checks.
- Marigold appears only on settle-up actions, and the button says exactly what will happen: "Settle up: you pay
  ₹1,160.00".

![Settle up with a UPI QR code](images/settle-1440-light.png)

### Bills that add themselves

Rent and Wi-Fi are set up once with a day of the month (1 to 28, so every month has it). Whenever a group is read, any
occurrence that has come due is added; if nobody opened the app for three months, all three are added. A daily
schedule does the same for groups nobody opens. Each occurrence has a month key and the database refuses duplicates,
so this is safe to run any number of times, even at the same moment. Bills fall due on the Indian calendar day.

### Colour is never the only signal

Jade means money coming back to you and coral means you owe, but every balance also says it in words: "you're owed",
"you owe" or "all settled". In a group, each person's balance is a bar that grows right (owed) or left (owes) from a
centre line, with the signed amount printed beside it and spoken by screen readers. Dark mode keeps the same meanings
with lighter jade and coral that still pass AA contrast.

## Visual direction

It should feel like money between friends, not a bank. **Bricolage Grotesque** has warmth at display sizes and stays
readable for numbers; big balances use its condensed, extra-bold cut with tabular numerals so they read as one shape.
The palette is cool mint-grey paper, deep jade, and marigold, the festive yellow you see at every Indian celebration,
reserved for settling up. The logo is two half-circles, one white and one marigold, on jade: a split, but still one
shape.

On a phone the app is a column with a bottom tab bar and the main action in a bar above it, never covering the list.
On a desktop it becomes a sidebar with every group and your balance in it, and a group splits into the history on the
left and the balances on the right.

![A group on a desktop](images/group-1440-light.png)

## Engineering notes

- **Rewritten from Expo to Next.js.** The first version was an Expo app with a Fastify API on SQLite. To host it on
  Vercel with the rest of the portfolio it became one Next.js app: Server Components read, Server Actions write, and
  Postgres replaced SQLite. The domain code moved over unchanged, with its tests.
- **A demo that can't be broken.** Every visitor gets a private copy of the demo people and groups, isolated in SQL
  (people in one copy can only find each other) and deleted after 48 hours by one cascading delete.
- **Idempotency.** Expenses and settlements carry a key generated once per form, and a unique constraint turns a racing
  retry into a replay, so a dropped connection never adds the same expense twice.
- **Pure domain logic.** Money, settling, UPI and recurring-bill rules live in `src/lib/domain` with no framework code.
  40 unit and service tests, including property tests over thousands of random groups and the service running on
  in-process Postgres with the real migrations; 11 browser tests on desktop and a 360px phone, with an automated
  accessibility check.

## What I'd do next

- Invite people by link, so a group can start before everyone has an account.
- Itemised receipts: photograph a bill, assign items to people.
- Group currencies for trips abroad, converted at the time of the expense.
- Test the settle-up graph with people who've never used a splitting app. Do "Before" and "Simplified" make sense
  without the explanation line?
