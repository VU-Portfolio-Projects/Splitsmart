# SplitSmart

Split shared costs with flatmates, friends and trips, exactly to the paisa, then settle up over UPI in as few payments as possible.

A React Native (Expo) app with a small Node API. Runs on iOS, Android and the web.

| Your groups | A group | Settle up |
|---|---|---|
| ![Groups](docs/images/groups.png) | ![Group](docs/images/group.png) | ![Settle up](docs/images/settle-simplified.png) |

## What it does

- **Groups** for a flat, a trip or office lunches, each showing what you owe or are owed, always in words as well as colour.
- **Expenses split three ways**: equally, by exact amounts, or by shares (2:1:1). The form shows each person's exact share as you type, and the split always adds up to the total. ₹1,000 three ways is ₹333.34 + ₹333.33 + ₹333.33.
- **Settle up in fewer payments.** SplitSmart nets everyone's debts and plans the fewest transfers it can. The seeded Goa trip goes from 10 payments to 4, and you can toggle between the two to see it.
- **Pay with UPI.** If the person you owe has added a UPI ID, one tap opens your UPI app with the amount and note filled in. SplitSmart never touches the money; you confirm with "I've paid".
- **Monthly bills** like rent or Wi-Fi are added automatically on their day each month, and catch up if nobody opened the app for a while.
- **This month**: your share of spending across all groups, by category and by day, compared with last month.

## Run it

Needs Node 22.13 or later (for the built-in `node:sqlite`).

```bash
# API (port 4500), seeds demo data on first start
cd server && npm install && npm run dev

# App
cd app && npm install
cp .env.example .env          # EXPO_PUBLIC_API_URL=http://localhost:4500
npx expo start                # press w for web, or scan the QR code with Expo Go
```

On a real phone, set `EXPO_PUBLIC_API_URL` to your computer's LAN address (for example `http://192.168.1.20:4500`).

Demo login: `asha@splitsmart.app` / `splitsmart`. Rohan, Priya, Kabir and Meera (`@splitsmart.app`) use the same password, so you can sign in as the other side of a payment.

## Tests

```bash
cd server && npm test     # 24 tests: splitting, settling, UPI links, recurring bills, API
cd app && npm test        # formatting and amount parsing
```

The splitting and settling tests are property-based: thousands of random groups check that no paisa is ever lost, that every plan leaves everyone exactly even, and that it never takes more than n−1 payments.

## How it's built

```
server/   Fastify + node:sqlite. Pure domain logic in src/domain (money, settle, upi, recurring), tested on its own.
app/      Expo Router (SDK 57), React Native SVG for the settle-up graph and charts, Bricolage Grotesque.
docs/     Case study and screenshots.
```

Read the [case study](docs/case-study.md) for the design and engineering decisions.
