import { expect, test } from "@playwright/test";
import { openGroup, startDemo } from "./helpers";

test("the main flow: demo, add an exact split, settle over UPI, see it from the other side", async ({ page }) => {
  await startDemo(page);
  await expect(page.locator("main").getByRole("link", { name: /Flat 302/ })).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: /Goa, / })).toBeVisible();

  // Add ₹1,000 split three ways: the preview shows the exact paise before saving.
  await openGroup(page, /Team lunches/);
  await page.getByRole("link", { name: /Add an expense/ }).first().click();
  await page.waitForURL(/\/add$/);
  await page.getByRole("textbox", { name: /^What was it for/ }).fill("Pizza Friday");
  await page.getByRole("textbox", { name: /^Amount/ }).fill("1000");
  await expect(page.getByText("₹333.34")).toBeVisible();
  await expect(page.getByText("₹333.33")).toHaveCount(2);
  await expect(page.getByText(/doesn't divide evenly/)).toBeVisible();
  await page.getByRole("button", { name: "Save ₹1,000.00 expense" }).click();
  await page.waitForURL(/\?added=1$/);
  await expect(page.locator("main").getByText("Pizza Friday", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("₹666.66").first()).toBeVisible(); // you lent

  // Settle up in the Goa trip: ten payments become four.
  await openGroup(page, /Goa, /);
  await page.getByRole("link", { name: /Settle up: you pay ₹1,160.00/ }).click();
  await page.waitForURL(/\/settle$/);
  await expect(page.getByText("10 payments become 4. Everyone ends up exactly even.")).toBeVisible();
  await page.getByText("Before: 10").click();
  await expect(page.getByRole("img", { name: /^Without simplifying, 10 payments/ })).toBeVisible();
  // A UPI deep link on a phone; on a desktop the same link as a QR code to scan.
  const pay = page.locator("a[href^=\"upi://pay\"]");
  if (test.info().project.name === "phone") await expect(pay).toBeVisible();
  else await expect(page.getByRole("img", { name: /^UPI QR code to pay Kabir Shah ₹1,160.00/ })).toBeVisible();
  await expect(pay).toHaveAttribute("href", /^upi:\/\/pay\?pa=kabir\.shah%40ybl&pn=Kabir%20Shah&am=1160\.00&cu=INR/);
  await page.getByRole("button", { name: "I've paid" }).click();
  await expect(page.getByText("10 payments become 3. Everyone ends up exactly even.")).toBeVisible();
  await expect(page.locator("a[href^=\"upi://pay\"]")).toHaveCount(0);

  // Switch to Kabir: he sees Asha's payment, from his side.
  await page.goto("/you");
  await page.locator("main").getByRole("combobox", { name: "You are" }).selectOption({ label: "Kabir Shah" });
  await page.locator("main").getByRole("button", { name: "Switch" }).click();
  await expect(page.getByText("kabir@splitsmart.app")).toBeVisible();
  await openGroup(page, /Goa, /);
  await page.getByRole("navigation", { name: "Group views" }).filter({ visible: true }).getByRole("link", { name: "Payments" }).click();
  await expect(page.getByText("Asha paid you").filter({ visible: true }).first()).toBeVisible();
});
