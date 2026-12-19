import { expect, test, type Page } from "@playwright/test";

import { PASSWORD, createContact, createJobFromContact, field, signUpWithCompany, uniqueEmail } from "./helpers";

const main = (page: Page) => page.getByRole("main");
const openMenu = (page: Page, title: string) => main(page).getByText(title, { exact: true }).click();

test("own-jobs-only sales rep, and the training link", async ({ page, browser }) => {
  test.slow(); // two people
  await signUpWithCompany(page, "Scoped Roofing");
  await createContact(page, "Hidden", "Customer", "1 Secret St");
  await createJobFromContact(page, "1000");
  const hiddenJob = page.url();

  // Sam joins as Sales and sees everything at first.
  await page.goto("/team");
  await field(page, "Their email").fill(uniqueEmail("sam"));
  await field(page, "Role").selectOption("sales");
  await page.getByRole("button", { name: "Create invite link" }).click();
  const box = page.getByRole("region", { name: "Invite someone" }).getByLabel("Invite link");
  await expect(box).toHaveValue(/\/invite\//);
  const ctx = await browser.newContext();
  const sam = await ctx.newPage();
  await sam.goto(await box.inputValue());
  await sam.getByRole("link", { name: "Create account" }).click();
  await field(sam, "Your name").fill("Sam Sales");
  await field(sam, "Password").fill(PASSWORD);
  await field(sam, "Confirm password").fill(PASSWORD);
  await sam.getByRole("button", { name: "Create account" }).click();
  await sam.getByRole("button", { name: "Join Scoped Roofing" }).click();
  await expect(sam).toHaveURL(/\/jobs$/);
  await sam.goto("/jobs?view=list");
  await expect(main(sam).getByText("Hidden Customer")).toBeVisible();

  // The owner limits Sales and adds the training link.
  await page.goto("/settings");
  await openMenu(page, "User permissions");
  const seeAll = main(page).getByRole("switch", { name: /^Sales: See all jobs/ });
  await expect(seeAll).toBeChecked();
  await expect(main(page).getByRole("switch", { name: /^(Crew|Admin): See all jobs/ })).toHaveCount(0);
  await seeAll.click();
  await expect(seeAll).not.toBeChecked();
  await openMenu(page, "Education link");
  await field(page, "Training website address").fill("not a site");
  await page.getByRole("button", { name: "Save training link" }).click();
  await expect(main(page).getByText(/Enter a web address/)).toBeVisible();
  await field(page, "Training website address").fill("learn.example.com/course");
  await page.getByRole("button", { name: "Save training link" }).click();
  await expect(main(page).getByText("Training link saved.")).toBeVisible();

  // Sam no longer sees that job or customer, but can make their own.
  await sam.goto("/jobs?view=list");
  await expect(main(sam).getByText("No jobs yet.")).toBeVisible();
  await sam.goto("/contacts");
  await expect(sam.getByRole("heading", { name: "Contacts" })).toBeVisible();
  await expect(main(sam).getByText("Hidden Customer")).toHaveCount(0);
  await sam.goto(hiddenJob);
  await expect(sam.getByText(/not found|could not be found/i).filter({ visible: true }).first()).toBeVisible();
  await createContact(sam, "Sams", "Customer", "2 Open St");
  await createJobFromContact(sam, "2000");
  await sam.goto("/jobs?view=list");
  await expect(main(sam).getByRole("list", { name: "Jobs" }).getByText("Sams Customer")).toBeVisible();
  await expect(main(sam).getByText("Showing only your jobs.")).toBeVisible();

  // Training: shown, then hidden once switched off.
  await sam.goto("/more");
  await expect(main(sam).getByRole("link", { name: "Training" })).toHaveAttribute(
    "href",
    "https://learn.example.com/course",
  );
  const training = main(page).getByRole("switch", { name: "Sales: See the training link" });
  await training.click();
  await expect(training).not.toBeChecked();
  await sam.reload();
  await expect(main(sam).getByRole("link", { name: "Team" })).toBeVisible();
  await expect(main(sam).getByRole("link", { name: "Training" })).toHaveCount(0);
  await ctx.close();
});

test("DocuSign credentials save without ever showing the key again", async ({ page }) => {
  await signUpWithCompany(page, "Signing Roofing");
  await page.goto("/settings");
  await openMenu(page, "Third-party credentials");
  const id = "11111111-2222-3333-4444-555555555555";
  for (const label of ["API account ID", "Integration key", "User ID"]) await field(page, label).fill(id);
  await page.getByRole("button", { name: "Save DocuSign" }).click();
  await expect(main(page).getByText("Paste the private key", { exact: true })).toBeVisible();
  // Not a real key.
  await field(page, "RSA private key").fill(
    "-----BEGIN RSA PRIVATE KEY-----\nfake-test-value\n-----END RSA PRIVATE KEY-----",
  );
  await page.getByRole("button", { name: "Save DocuSign" }).click();
  await expect(main(page).getByText("DocuSign credentials saved.")).toBeVisible();

  await page.reload();
  await openMenu(page, "Third-party credentials");
  await expect(field(page, "API account ID")).toHaveValue(id);
  await expect(field(page, "Replace private key (optional)")).toHaveValue("");
  expect(await page.content()).not.toContain("fake-test-value");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.screen.width)).toBeLessThanOrEqual(0);

  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Remove DocuSign" }).click();
  await expect(main(page).getByText("DocuSign credentials removed.")).toBeVisible();
  await expect(main(page).getByText("Not set up")).toBeVisible();
});
