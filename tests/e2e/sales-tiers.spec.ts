import { expect, test, type Browser, type Page } from "@playwright/test";

import { PASSWORD, field, signUpWithCompany, uniqueEmail } from "./helpers";

const main = (page: Page) => page.getByRole("main");
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.screen.width);

async function openSales(page: Page) {
  await page.goto("/settings");
  await main(page).getByText("Sales settings", { exact: true }).click();
}

async function addTier(page: Page, name: string, rate: string) {
  await page.getByRole("button", { name: "Add a tier" }).click();
  await field(page, "Tier name").fill(name);
  await field(page, "Commission rate (%)").fill(rate);
  await page.getByRole("button", { name: "Save tier" }).click();
  await expect(main(page).getByRole("button", { name: `Edit ${name}` })).toBeVisible();
}

/** Invites someone and has them join in their own browser. `tier` is only offered to owners inviting sales. */
async function inviteAndJoin(browser: Browser, page: Page, person: string, role: string, company: string, tier?: string) {
  await page.goto("/team");
  await field(page, "Their email").fill(uniqueEmail(role));
  await field(page, "Role").selectOption(role);
  if (tier) await field(page, "Sales tier").selectOption({ label: tier });
  await page.getByRole("button", { name: "Create invite link" }).click();
  const link = page.getByRole("region", { name: "Invite someone" }).getByLabel("Invite link");
  await expect(link).toHaveValue(/\/invite\//);
  const ctx = await browser.newContext();
  const joiner = await ctx.newPage();
  await joiner.goto(await link.inputValue());
  await joiner.getByRole("link", { name: "Create account" }).click();
  await field(joiner, "Your name").fill(person);
  await field(joiner, "Password").fill(PASSWORD);
  await field(joiner, "Confirm password").fill(PASSWORD);
  await joiner.getByRole("button", { name: "Create account" }).click();
  await joiner.getByRole("button", { name: `Join ${company}` }).click();
  await expect(joiner).toHaveURL(/\/jobs$/);
  return joiner;
}

test("an owner sets up tiers, gives them to reps, and controls what reps see", async ({ page, browser }) => {
  test.slow(); // two people
  page.on("dialog", (d) => void d.accept());
  await signUpWithCompany(page, "Tier Roofing");
  await openSales(page);
  await expect(main(page).getByText(/No tiers yet/)).toBeVisible();

  await page.getByRole("button", { name: "Add a tier" }).click();
  await field(page, "Tier name").fill("Tier 1");
  await field(page, "Commission rate (%)").fill("150");
  await page.getByRole("button", { name: "Save tier" }).click();
  await expect(main(page).getByText(/Enter a rate from 0.01 to 100/)).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await addTier(page, "Tier 1", "10");
  await addTier(page, "Tier 2", "12.5");
  await addTier(page, "Mistake", "1");
  await page.getByRole("button", { name: "Delete Mistake" }).click();
  await expect(main(page).getByRole("button", { name: "Edit Mistake" })).toHaveCount(0);

  // The invited rep starts on the tier picked for them, and sees only that.
  const sam = await inviteAndJoin(browser, page, "Sam Sales", "sales", "Tier Roofing", "Tier 1 (10%)");
  await sam.goto("/more");
  await expect(main(sam).getByText("Tier 1 (10%)")).toBeVisible();
  await expect(main(sam).getByRole("link", { name: "Settings" })).toHaveCount(0);
  await sam.goto("/team");
  await expect(main(sam).getByRole("list", { name: "Team members" })).toBeVisible();
  await expect(main(sam).getByText(/Tier \d|Sales tier/)).toHaveCount(0);

  // The owner moves them.
  await page.goto("/team");
  const tier = field(page, "Sales tier for Sam Sales");
  await expect(tier.locator("option:checked")).toHaveText("Tier 1 (10%)");
  await tier.selectOption({ label: "Tier 2 (12.5%)" });
  await expect(tier).toBeEnabled();
  await page.reload();
  await expect(tier.locator("option:checked")).toHaveText("Tier 2 (12.5%)");
  expect(await fits(page)).toBe(true);
  await page.screenshot({ path: test.info().outputPath("team.png"), fullPage: true });
  await sam.goto("/more");
  await expect(main(sam).getByText("Tier 2 (12.5%)")).toBeVisible();

  // A tier in use can't be retired; one that was used can, and comes back.
  await openSales(page);
  await page.getByRole("button", { name: "Retire Tier 2" }).click();
  await expect(main(page).getByText(/Move them to another tier first/)).toBeVisible();
  await page.getByRole("button", { name: "Retire Tier 1" }).click();
  await page.getByRole("button", { name: "Bring back Tier 1" }).click();
  await expect(main(page).getByRole("button", { name: "Retire Tier 1" })).toBeVisible();

  // Changing the rate reaches the rep; hiding it hides it.
  await page.getByRole("button", { name: "Edit Tier 2" }).click();
  await field(page, "Commission rate (%)").fill("13");
  await page.getByRole("button", { name: "Save tier" }).click();
  await expect(main(page).getByText("13%", { exact: true })).toBeVisible();
  await expect(main(page).getByText(/Move them to another tier first/)).toHaveCount(0);
  expect(await fits(page)).toBe(true);
  await page.screenshot({ path: test.info().outputPath("sales-settings.png"), fullPage: true });
  await sam.reload();
  await expect(main(sam).getByText("Tier 2 (13%)")).toBeVisible();
  const see = main(page).getByRole("switch", { name: "Sales reps can see their own tier and rate" });
  await see.click();
  await expect(see).not.toBeChecked();
  await sam.reload();
  await expect(main(sam).getByText("Role", { exact: true })).toBeVisible();
  await expect(main(sam).getByText(/Tier 2/)).toHaveCount(0);
  await sam.context().close();
});

test("owners can let admins and office manage sales settings, and admins credentials", async ({ page, browser }) => {
  test.slow(); // three people
  await signUpWithCompany(page, "Switch Roofing");
  await openSales(page);
  await addTier(page, "Tier 1", "10");
  const ada = await inviteAndJoin(browser, page, "Ada Admin", "admin", "Switch Roofing");
  const otis = await inviteAndJoin(browser, page, "Otis Office", "office", "Switch Roofing");
  const menu = (p: Page, title: string) => main(p).getByText(title, { exact: true });

  // Everything starts off.
  await ada.goto("/settings");
  await expect(menu(ada, "Crew settings")).toBeVisible();
  await expect(menu(ada, "Sales settings")).toHaveCount(0);
  await expect(menu(ada, "Third-party credentials")).toHaveCount(0);
  await otis.goto("/more");
  await expect(main(otis).getByRole("link", { name: "Team" })).toBeVisible();
  await expect(main(otis).getByRole("link", { name: "Settings" })).toHaveCount(0);
  await otis.goto("/settings");
  await expect(otis).toHaveURL(/\/more$/);

  await page.goto("/settings");
  await menu(page, "User permissions").click();
  for (const name of [
    "Admin: Manage sales settings, and each rep's tier and rate",
    "Office: Manage sales settings, and each rep's tier and rate",
    "Admin: Change third-party credentials",
  ]) {
    const permission = main(page).getByRole("switch", { name });
    await expect(permission).not.toBeChecked();
    await permission.click();
    await expect(permission).toBeChecked();
  }
  await expect(main(page).getByRole("switch", { name: /^(Office|Sales|Crew): Change third-party/ })).toHaveCount(0);
  await expect(main(page).getByRole("switch", { name: /^(Sales|Crew): Manage sales/ })).toHaveCount(0);
  expect(await fits(page)).toBe(true);
  await page.screenshot({ path: test.info().outputPath("permissions.png"), fullPage: true });

  // The admin gets both menus.
  await ada.reload();
  await expect(menu(ada, "Third-party credentials")).toBeVisible();
  await menu(ada, "Sales settings").click();
  await addTier(ada, "Tier 2", "15");

  // Office gets a Settings page with only the sales menu, and tiers on the Team page.
  await otis.goto("/more");
  await main(otis).getByRole("link", { name: "Settings" }).click();
  await menu(otis, "Sales settings").click();
  await expect(main(otis).getByRole("button", { name: "Edit Tier 2" })).toBeVisible();
  await expect(menu(otis, "Crew settings")).toHaveCount(0);
  await expect(menu(otis, "User permissions")).toHaveCount(0);
  expect(await fits(otis)).toBe(true);
  const sam = await inviteAndJoin(browser, page, "Sam Sales", "sales", "Switch Roofing");
  await otis.goto("/team");
  await field(otis, "Sales tier for Sam Sales").selectOption({ label: "Tier 2 (15%)" });
  await expect(field(otis, "Sales tier for Sam Sales").locator("option", { hasText: "Choose a tier" })).toHaveCount(0);
  await sam.goto("/more");
  await expect(main(sam).getByText("Tier 2 (15%)")).toBeVisible();
  for (const p of [ada, otis, sam]) await p.context().close();
});

test("an admin invites a rep without seeing tiers, and the owner is told to choose one", async ({ page, browser }) => {
  test.slow(); // three people
  await signUpWithCompany(page, "Notice Roofing");
  await openSales(page);
  await addTier(page, "Tier 1", "10");
  const ada = await inviteAndJoin(browser, page, "Ada Admin", "admin", "Notice Roofing");

  await ada.goto("/settings");
  await expect(main(ada).getByText("Crew settings", { exact: true })).toBeVisible();
  await expect(main(ada).getByText("Sales settings", { exact: true })).toHaveCount(0);
  const rita = await inviteAndJoin(browser, ada, "Rita Rep", "sales", "Notice Roofing");
  await ada.goto("/team");
  await expect(main(ada).getByText("Rita Rep")).toBeVisible();
  await expect(main(ada).getByText(/Tier 1|Sales tier/)).toHaveCount(0);

  await page.goto("/notices");
  await main(page).getByRole("button", { name: /Choose a sales rep's tier.*Rita Rep/ }).click();
  await expect(page).toHaveURL(/\/team$/);
  const tier = field(page, "Sales tier for Rita Rep");
  await tier.selectOption({ label: "Tier 1 (10%)" });
  await expect(tier.locator("option", { hasText: "Choose a tier" })).toHaveCount(0);
  await page.goto("/notices");
  await expect(main(page).getByText(/No notices yet/)).toBeVisible();
  await rita.goto("/more");
  await expect(main(rita).getByText("Tier 1 (10%)")).toBeVisible();
  await ada.context().close();
  await rita.context().close();
});
