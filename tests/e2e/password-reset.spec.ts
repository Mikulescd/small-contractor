import { expect, test, type Browser, type Page } from "@playwright/test";

import { PASSWORD, field, signUpWithCompany, uniqueEmail } from "./helpers";

const NEW_PASSWORD = "brand-new-horse-2";
const MAILPIT = "http://127.0.0.1:54324/api/v1"; // local Supabase's mail catcher

const main = (page: Page) => page.getByRole("main");

async function newPage(browser: Browser) {
  const ctx = await browser.newContext();
  return { ctx, page: await ctx.newPage() };
}

/** The link in the latest email to this address (Supabase's default template, like production). */
async function emailLinkFor(email: string): Promise<string> {
  let link = "";
  await expect(async () => {
    const search = await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:"${email}"`)}`);
    const { messages } = (await search.json()) as { messages: { ID: string }[] };
    expect(messages.length).toBeGreaterThan(0);
    const message = (await (await fetch(`${MAILPIT}/message/${messages[0].ID}`)).json()) as { HTML: string };
    const href = /href="([^"]+)"/.exec(message.HTML)?.[1].replaceAll("&amp;", "&");
    expect(href).toContain("/auth/v1/verify?token=");
    link = href!;
  }).toPass();
  return link;
}

async function chooseNewPassword(page: Page, password: string) {
  await expect(page.getByRole("heading", { name: "Choose a new password" })).toBeVisible();
  await field(page, "New password").fill(password);
  await field(page, "Confirm new password").fill(password);
  await page.getByRole("button", { name: "Save new password" }).click();
}

async function logIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await field(page, "Email").fill(email);
  await field(page, "Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

test("forgot password: email link sets a new password and works once", async ({ page, browser }) => {
  const { email } = await signUpWithCompany(page, "Forgetful Roofing");

  const phone = await newPage(browser);
  const p = phone.page;
  await p.goto("/login");
  await p.getByRole("link", { name: "Forgot password?" }).click();
  await expect(p.getByRole("heading", { name: "Reset your password" })).toBeVisible();
  await field(p, "Email").fill(email);
  await p.getByRole("button", { name: "Email me a reset link" }).click();
  await expect(p.getByText(`If ${email} has an account`)).toBeVisible();

  const link = await emailLinkFor(email);
  await p.goto(link);
  await expect(p).toHaveURL(/\/reset-password$/);

  await field(p, "New password").fill(NEW_PASSWORD);
  await field(p, "Confirm new password").fill("something-else");
  await p.getByRole("button", { name: "Save new password" }).click();
  await expect(p.getByText("Passwords don't match")).toBeVisible();
  await chooseNewPassword(p, PASSWORD);
  await expect(p.getByText("That's already your password")).toBeVisible();
  await chooseNewPassword(p, NEW_PASSWORD);
  await expect(p).toHaveURL(/\/jobs$/);

  // The old password and the used link no longer work; the new password does.
  await phone.ctx.clearCookies();
  await logIn(p, email, PASSWORD);
  await expect(p.getByText("Email or password is incorrect.")).toBeVisible();
  await p.goto(link);
  await expect(p).toHaveURL(/\/forgot-password\?error=link$/);
  await expect(p.getByText(/reset link is invalid, expired or already used/)).toBeVisible();
  await logIn(p, email, NEW_PASSWORD);
  await expect(p).toHaveURL(/\/jobs$/);
  await phone.ctx.close();
});

test("forgot password gives the same answer for an unknown email", async ({ page }) => {
  const email = uniqueEmail("nobody");
  await page.goto("/forgot-password");
  await field(page, "Email").fill(email);
  await page.getByRole("button", { name: "Email me a reset link" }).click();
  await expect(page.getByText(`If ${email} has an account`)).toBeVisible();
});

test("role permissions decide who can send a teammate a password reset", async ({ page, browser }) => {
  test.slow(); // three people, two emails
  const { email: ownerEmail } = await signUpWithCompany(page, "Permit Roofing");

  // Olive joins as Office.
  const oliveEmail = uniqueEmail("olive");
  await page.goto("/team");
  await field(page, "Their email").fill(oliveEmail);
  await field(page, "Role").selectOption("office");
  await page.getByRole("button", { name: "Create invite link" }).click();
  const box = page.getByRole("region", { name: "Invite someone" }).getByLabel("Invite link");
  await expect(box).toHaveValue(/\/invite\//);
  const olive = await newPage(browser);
  const o = olive.page;
  await o.goto(await box.inputValue());
  await o.getByRole("link", { name: "Create account" }).click();
  await field(o, "Your name").fill("Olive Office");
  await field(o, "Password").fill(PASSWORD);
  await field(o, "Confirm password").fill(PASSWORD);
  await o.getByRole("button", { name: "Create account" }).click();
  await o.getByRole("button", { name: "Join Permit Roofing" }).click();
  await expect(o).toHaveURL(/\/jobs$/);

  // Office: off by default, and no Settings.
  await o.goto("/team");
  await expect(main(o).getByText("Olive Office")).toBeVisible();
  await expect(main(o).getByRole("button", { name: /Reset password/ })).toHaveCount(0);
  await o.goto("/settings");
  await expect(o).toHaveURL(/\/more$/);
  await expect(main(o).getByRole("link", { name: "Settings" })).toHaveCount(0);

  // The owner switches it on for Office.
  await page.goto("/more");
  await main(page).getByRole("link", { name: "Settings" }).click();
  const permissions = (p: Page) => main(p).getByText("User permissions", { exact: true });
  await permissions(page).click();
  const officeSwitch = main(page).getByRole("switch", { name: /^Office: Send password resets/ });
  await expect(main(page).getByRole("switch", { name: /^Admin: Send password resets/ })).toBeChecked();
  await expect(officeSwitch).not.toBeChecked();
  await officeSwitch.click();
  await expect(officeSwitch).toBeChecked();
  await page.reload();
  await permissions(page).click();
  await expect(officeSwitch).toBeChecked();

  // Olive can now send the owner a reset; the link works in a browser that never asked for it.
  await o.goto("/team");
  o.once("dialog", (d) => d.accept());
  await main(o).getByRole("button", { name: "Reset password for Pat Roofer" }).click();
  await expect(main(o).getByText(`Reset link sent to ${ownerEmail}.`)).toBeVisible();
  const ownerPhone = await newPage(browser);
  await ownerPhone.page.goto(await emailLinkFor(ownerEmail));
  await expect(ownerPhone.page.getByText(`For ${ownerEmail}`)).toBeVisible();
  await chooseNewPassword(ownerPhone.page, NEW_PASSWORD);
  await expect(ownerPhone.page).toHaveURL(/\/jobs$/);

  // Admins see the permissions but can't change them.
  const p = ownerPhone.page;
  await p.goto("/team");
  await main(p).getByRole("combobox", { name: "Role for Olive Office" }).selectOption("admin");
  await expect(async () => {
    await o.goto("/settings");
    await expect(o.getByRole("heading", { name: "Settings", exact: true })).toBeVisible({ timeout: 1_000 });
  }).toPass();
  await expect(main(o).getByText("Third-party credentials", { exact: true })).toHaveCount(0);
  await permissions(o).click();
  await expect(main(o).getByText("Only owners can change the switches.")).toBeVisible();
  for (const s of await main(o).getByRole("switch").all()) await expect(s).toBeDisabled();

  await olive.ctx.close();
  await ownerPhone.ctx.close();
});
