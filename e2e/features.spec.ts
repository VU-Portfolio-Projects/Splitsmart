import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { openGroup, startDemo } from "./helpers";

test("monthly bills: set one up, see it, stop it", async ({ page }) => {
  await startDemo(page);
  await openGroup(page, /Team lunches/);
  await page.getByRole("link", { name: /Monthly bills/ }).click();
  await page.getByRole("link", { name: "Add a monthly bill" }).click();
  await page.getByRole("textbox", { name: "Bill" }).fill("Office coffee machine");
  await page.getByRole("textbox", { name: /Amount each month/ }).fill("1500");
  await page.getByRole("combobox", { name: /Day of the month/ }).selectOption("28");
  await page.getByRole("button", { name: "Add monthly bill" }).click();
  await page.waitForURL(/tab=monthly$/);
  await expect(page.locator("main").getByText("Office coffee machine", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(/split 3 ways\. Next on 28 /)).toBeVisible();
  await page.getByRole("button", { name: "Stop Office coffee machine" }).click();
  await expect(page.getByText("Office coffee machine")).toHaveCount(0);
});

test("groups: create one with people, add someone later, remove an expense", async ({ page }) => {
  await startDemo(page);
  await page.goto("/groups/new");
  await page.getByRole("textbox", { name: "Group name" }).fill("Pondicherry weekend");
  await page.getByLabel("Icon 🏖️").check({ force: true });
  await page.getByRole("textbox", { name: "Add people by email" }).fill("rohan@splitsmart.app, nobody@example.com");
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page.getByText("No SplitSmart account uses nobody@example.com")).toBeVisible();
  await page.getByRole("textbox", { name: "Add people by email" }).fill("rohan@splitsmart.app");
  await page.getByRole("button", { name: "Create group" }).click();
  await page.waitForURL(/\/groups\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: /Pondicherry weekend/ })).toBeVisible();
  await expect(page.getByText("2 people", { exact: false })).toBeVisible();

  await page.getByText("Add someone").click();
  await page.getByRole("textbox", { name: "Their email" }).fill("meera@splitsmart.app");
  await page.getByRole("button", { name: "Add to group" }).click();
  await expect(page.getByText("Added meera@splitsmart.app.")).toBeVisible();
  await expect(page.locator("main").getByText("Meera Iyer", { exact: true })).toBeVisible();

  await openGroup(page, /Team lunches/);
  await page.getByText("Remove Truffles").click();
  await page.getByRole("button", { name: "Remove expense" }).click();
  await expect(page.getByText("Truffles")).toHaveCount(0);
});

test("accounts: create one, sign out, sign in; wrong passwords are refused", async ({ page }) => {
  // Creates a real account, so it runs locally only; live runs would leave accounts behind in production.
  test.skip(!!process.env.E2E_BASE_URL, "local only");
  const email = `e2e-${Date.now()}@example.com`;
  await page.goto("/?mode=register");
  await page.getByRole("textbox", { name: "Your name" }).fill("Dev Patel");
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByLabel("Password").fill("correct horse");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/groups");
  await expect(page.getByText("No groups yet")).toBeVisible();

  await page.goto("/you");
  await page.getByRole("textbox", { name: "Your UPI ID" }).fill("not a upi id");
  await page.getByRole("button", { name: "Save UPI ID" }).click();
  await expect(page.getByText(/doesn't look like a UPI ID/)).toBeVisible();
  await page.getByRole("textbox", { name: "Your UPI ID" }).fill("dev.patel@okhdfc");
  await page.getByRole("button", { name: "Save UPI ID" }).click();
  await expect(page.getByText(/Friends can now pay you/)).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL((u) => u.pathname === "/");

  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByLabel("Password").fill("wrong horse");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("That email and password don't match.")).toBeVisible();
  await page.getByLabel("Password").fill("correct horse");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/groups");

  // Signed-in pages are private.
  await page.context().clearCookies();
  await page.goto("/groups");
  await expect(page).toHaveURL(/\/\?signedOut=1$/);
});

test("the README demo login opens a private copy", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Email" }).fill("rohan@splitsmart.app");
  await page.getByLabel("Password").fill("splitsmart");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/groups");
  await expect(page.getByText("Hi Rohan")).toBeVisible();
});

test("installable: manifest, icons and service worker are served", async ({ request }) => {
  const m = await (await request.get("/manifest.webmanifest")).json();
  expect(m.display).toBe("standalone");
  expect(m.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  for (const i of m.icons) expect((await request.get(i.src)).status()).toBe(200);
  expect((await request.get("/sw.js")).status()).toBe(200);
  expect((await request.get("/offline.html")).status()).toBe(200);
  expect(await (await request.get("/api/health")).json()).toEqual({ ok: true });
});

test("no automatically detectable accessibility problems on the key screens", async ({ page }) => {
  // Reduced motion, so axe never samples a card halfway through its fade-in.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await startDemo(page);
  const check = async () => {
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
  };
  await check();
  await openGroup(page, /Goa, /);
  await check();
  await page.getByRole("link", { name: /Settle up/ }).click();
  await page.waitForURL(/settle$/);
  await check();
  await page.goto("/month");
  await check();
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
  await check();
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
  await page.goto("/");
  await page.context().clearCookies();
  await page.goto("/");
  await check();
});

test("other people's groups are not found", async ({ page, browser }) => {
  await startDemo(page);
  await openGroup(page, /Flat 302/);
  const url = page.url();
  const other = await browser.newPage();
  await startDemo(other);
  await other.goto(url);
  await expect(other.getByRole("heading", { name: "Not here" })).toBeVisible();
  await other.close();
});
