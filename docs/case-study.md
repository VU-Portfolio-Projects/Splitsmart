# SplitSmart: splitting money without the awkward reminders

**Role:** product designer and engineer. **Platform:** iOS, Android and web (Expo). **Stack:** React Native, Expo Router, Node, SQLite.

## The problem

Three flatmates in Bengaluru share rent, electricity, groceries and a Wi-Fi bill. Every month someone keeps a spreadsheet, someone forgets to pay, and someone ends up chasing ₹312 over WhatsApp. Splitting apps exist. I designed around three problems they leave open:

1. **Rounding.** "It said I owe ₹333.33 but the total was ₹1,000." Small mismatches make people distrust the whole ledger.
2. **Too many payments.** After a trip with five friends, everyone owes everyone. Ten small UPI transfers feel like admin.
3. **The ask.** Reminding a friend to pay is the uncomfortable part, so people don't, and balances drift for months.

## Who it's for

- **Flatmates** with recurring bills and one person who always pays the landlord.
- **Trip groups** with a burst of shared spending and a messy settle-up at the end.
- **Colleagues** splitting lunches, small and frequent.

The primary job: *know what I owe, pay it in one tap, and never argue about the numbers.*

## Decisions

### Exact to the paisa, and visible

All money is stored as whole paise. Splits use the largest-remainder method: everyone gets their exact share rounded down, and the leftover paise go one at a time to whoever was rounded down most, with ties going to the first person listed. The total always matches.

The design decision was to **show** this rather than hide it. The add-expense form asks the server for a split preview as you type, so you see ₹333.34, ₹333.33, ₹333.33 before saving. When a split doesn't divide evenly, a single line explains where the extra paisa went. For "by amount" splits, the form says "₹200.00 left to assign" in place of a generic error.

![Add expense](images/add-expense.png)

### Fewer payments, shown as a picture

Settling up nets everyone to one balance, then matches the person owed most with the person who owes most until everyone is even. Exact matches are paired first, because one payment then clears two people. The absolute minimum is NP-hard, but this greedy approach never needs more than n−1 payments for n people, and property tests check that bound on thousands of random groups.

A number like "4 payments instead of 10" is abstract, so the settle-up screen draws the group as a circle of people with arrows for who pays whom. A toggle cross-fades between the tangled "Before" and the simplified plan. It's the one animated moment in the app, and it explains the feature without any copy.

![Before and after](images/settle-before-after.png)

### Make the ask unnecessary

The app never sends reminders. Instead it removes the reasons people put off paying:

- If the person you owe has a UPI ID, the settle-up card shows **Pay ₹1,160.00 with UPI**. It opens their UPI app through a standard `upi://pay` link with the amount and a note filled in.
- SplitSmart never moves money. After paying in their own app, the person taps **I've paid**. Either side of a payment can record it, and nobody else can.
- You can't record paying more than you owe, which stops typos from creating new debts.
- The settle-up button uses marigold, the only place that colour appears, and says exactly what will happen: "Settle up: you pay ₹1,160.00".

### Bills that add themselves

Rent and Wi-Fi are set up once with a day of the month (1–28, so every month has it). When the group is opened, any occurrence that has come due is added. If nobody opened the app for three months, all three are added. Each occurrence has a period key, and the database rejects duplicates, so this is safe to run any number of times.

### Colour is never the only signal

Jade means money coming back to you and coral means you owe, but every balance also says it in words: "you're owed", "you owe" or "all settled". Screen readers get the full sentence. Balances in the member strip use + and − signs as well as colour.

## Visual direction

I wanted it to feel like money between friends, not a bank. **Bricolage Grotesque** has some warmth and quirk at display sizes while staying readable for numbers. The palette is cool mint-grey paper, deep jade, and marigold. Marigold nods to the festive yellow you see at every Indian celebration, and it's reserved for the settle-up action. The logo is two half-circles, one jade and one marigold: a split, but still one shape.

## Engineering notes

- **Idempotency.** Expenses and settlements accept an idempotency key, and the app generates one per attempt, so a retry after a dropped connection never adds the same expense twice.
- **Pure domain logic.** Money, settling, UPI and recurring-bill rules live in `server/src/domain` with no framework code and are tested on their own. There are 14 domain tests, including property tests over thousands of random groups, and 10 API tests against an in-memory database.
- **One codebase, three platforms.** The same Expo Router screens run on iOS, Android and the web. The web build copies the UPI link instead of opening it, because browsers can't hand off to UPI apps.

## What I'd do next

- Itemised receipts: photograph a bill, assign items to people.
- Group currencies for trips abroad, converted at the time of the expense.
- Test the settle-up graph with people who've never used a splitting app. Does "Before" and "Simplified" make sense without the explanation line?
