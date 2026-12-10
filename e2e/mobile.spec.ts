import { expect, test } from "@playwright/test";
import { openGroup, startDemo } from "./helpers";

test("phone layout: tab bar, no sideways scrolling, the main action always reachable", async ({ page }) => {
  test.skip(test.info().project.name !== "phone", "phone only");
  await startDemo(page);
  const nav = page.getByRole("navigation", { name: "Main" }).filter({ visible: true });
  await expect(nav.getByRole("link", { name: "Groups" })).toHaveAttribute("aria-current", "page");
  for (const path of ["/groups", "/month", "/you"]) {
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  }
  await openGroup(page, /Goa, /);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  // Everyone's balance is visible, not hidden in a sideways scroller.
  for (const name of ["Kabir Shah", "Rohan Kulkarni", "Meera Iyer", "Priya Nair"]) await expect(page.locator("main").getByText(name, { exact: true }).filter({ visible: true }).first()).toBeVisible();
  const add = page.getByRole("link", { name: /Add an expense/ }).filter({ visible: true });
  await expect(add).toBeInViewport();
});
