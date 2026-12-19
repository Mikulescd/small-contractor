import { expect, test } from "@playwright/test";

import { signUpWithCompany } from "./helpers";

test("the owner chooses when crew reminders go out", async ({ page }) => {
  await signUpWithCompany(page, "Remind Co");
  await page.goto("/settings");
  const main = page.getByRole("main");
  await main.getByText("Crew settings", { exact: true }).click();
  const rows = main.getByRole("list", { name: "Crew reminders" }).getByRole("listitem");
  await expect(rows).toHaveText(["2 days before at 8:00 AM", "1 day before at 8:00 AM", "The same day at 7:00 AM"]);

  await expect(main.getByText(/can't go out until you choose a time zone/)).toBeVisible();
  await main.getByLabel("Time zone").selectOption({ label: "Mountain" });
  await expect(main.getByText(/can't go out until you choose a time zone/)).toHaveCount(0);

  // Adding one that's already there is refused; a new one lands in order.
  await main.getByRole("button", { name: "Add reminder" }).click();
  await expect(main.getByText("You already have that reminder.")).toBeVisible();
  await main.getByLabel("Day", { exact: true }).selectOption({ label: "7 days before" });
  await main.getByLabel("Time", { exact: true }).selectOption({ label: "9:30 AM" });
  await main.getByRole("button", { name: "Add reminder" }).click();
  await expect(rows).toHaveCount(4);
  await expect(rows.first()).toHaveText("7 days before at 9:30 AM");
  await main.getByRole("button", { name: "Remove reminder: 2 days before at 8:00 AM" }).click();
  await expect(rows).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.screen.width)).toBe(true);

  await page.reload();
  await main.getByText("Crew settings", { exact: true }).click();
  await expect(rows).toHaveText(["7 days before at 9:30 AM", "1 day before at 8:00 AM", "The same day at 7:00 AM"]);
  await expect(main.getByLabel("Time zone")).toHaveValue("America/Denver");

  await main.getByText("Crew settings", { exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath("reminders.png") });

  for (let left = 3; left > 0; left--) {
    await rows.first().getByRole("button").click();
    await expect(rows).toHaveCount(left - 1);
  }
  await expect(main.getByText(/^No reminders\./)).toBeVisible();
});
