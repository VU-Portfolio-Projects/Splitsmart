import { expect, type Page } from "@playwright/test";

/** Starts a fresh private demo copy, signed in as Asha. */
export async function startDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Try the demo as Asha" }).click();
  await page.waitForURL("**/groups");
  await expect(page.getByRole("heading", { name: "Your groups" })).toBeVisible();
}

/** Opens a group from the list on the groups page. */
export async function openGroup(page: Page, name: RegExp) {
  await page.goto("/groups");
  await page.locator("main").getByRole("link", { name }).first().click();
  await page.waitForURL(/\/groups\/[0-9a-f-]{36}$/);
}
