import { expect, test } from "@playwright/test";

// Guards against an unstyled production build: a webpack build once shipped
// without Tailwind while every behaviour test still passed.
test("the production build is styled", async ({ page }) => {
  await page.goto("/");
  const h1 = page.getByRole("heading", { level: 1 });
  await expect(h1).toBeVisible();
  expect(await h1.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThan(40);
  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(/Bricolage/i);
  await expect.poll(() => page.evaluate(() => document.fonts.check('700 16px "Bricolage Grotesque"'))).toBe(true);
  const demo = page.getByRole("button", { name: "Try the demo as Asha" });
  expect(await demo.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(15, 110, 90)");
  expect(await demo.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
});
