import { expect, test, type Browser, type Page } from "@playwright/test";

import { addCrewMember } from "./admin";
import { PASSWORD, field, signUpWithCompany, uniqueEmail } from "./helpers";

const main = (page: Page) => page.getByRole("main");

async function newPage(browser: Browser) {
  const ctx = await browser.newContext();
  return { ctx, page: await ctx.newPage() };
}

/** On the Team page: invite an email with a role, return the link shown. */
async function invite(page: Page, email: string, role: string) {
  await field(page, "Their email").fill(email);
  await field(page, "Role").selectOption(role);
  await page.getByRole("button", { name: "Create invite link" }).click();
  // Read the box under the form, not one left open in the invites list by "New link".
  const box = page.getByRole("region", { name: "Invite someone" }).getByLabel("Invite link");
  await expect(box).toHaveValue(/\/invite\//);
  const link = await box.inputValue();
  expect(link).toMatch(/\/invite\/[A-Za-z0-9_-]{43}$/);
  await page.getByRole("button", { name: "Invite someone else" }).click();
  return link;
}

async function signUp(page: Page, name: string, email?: string) {
  if (email) {
    await page.goto("/signup");
    await field(page, "Email").fill(email);
  } else {
    await expect(field(page, "Email")).not.toHaveValue("");
  }
  await field(page, "Your name").fill(name);
  await field(page, "Password").fill(PASSWORD);
  await field(page, "Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
}

test("invite by link: a new person signs up and joins; the owner changes their role, then removes them", async ({
  page,
  browser,
}) => {
  await signUpWithCompany(page, "Invite Roofing");
  await page.goto("/more");
  await main(page).getByRole("link", { name: "Team" }).click();
  await expect(page.getByRole("heading", { name: "Team" })).toBeVisible();

  const email = uniqueEmail("invitee");
  const link = await invite(page, email.toUpperCase(), "crew"); // stored lowercase
  await expect(main(page).getByRole("list", { name: "Open invites" }).getByText(email)).toBeVisible();

  // The invitee opens the link signed out, signs up with the invited email (prefilled) and joins.
  const invitee = await newPage(browser);
  const p2 = invitee.page;
  await p2.goto(link);
  await expect(p2.getByRole("heading", { name: "Join Invite Roofing" })).toBeVisible();
  await p2.getByRole("link", { name: "Create account" }).click();
  await expect(field(p2, "Email")).toHaveValue(email);
  await signUp(p2, "Ivy Invitee");
  await expect(p2.getByRole("heading", { name: "You've been invited" })).toBeVisible();
  // Invited people can only join; no option to start their own company.
  await expect(field(p2, "Company name")).toHaveCount(0);
  await expect(p2.getByRole("button", { name: "Create company" })).toHaveCount(0);
  await p2.getByRole("button", { name: "Join Invite Roofing" }).click();
  await expect(p2).toHaveURL(/\/jobs$/);
  await expect(main(p2).getByRole("link", { name: "New job" })).toHaveCount(0); // crew

  // The owner sees them on the team; the invite is used up.
  await page.reload();
  const members = main(page).getByRole("list", { name: "Team members" });
  await expect(members.getByText("Ivy Invitee")).toBeVisible();
  await expect(members.getByText(email)).toBeVisible();
  await expect(main(page).getByText("No open invites.")).toBeVisible();
  await expect(members.getByRole("combobox")).toHaveCount(1); // not for the owner's own row

  // Crew → Sales: they can now create jobs.
  const roleSelect = main(page).getByRole("combobox", { name: "Role for Ivy Invitee" });
  await expect(roleSelect).toHaveValue("crew");
  await roleSelect.selectOption("sales");
  await expect(async () => {
    await p2.reload();
    await expect(main(p2).getByRole("link", { name: "New job" }).first()).toBeVisible({ timeout: 1_000 });
  }).toPass();

  // Remove: they lose access right away.
  page.once("dialog", (d) => d.accept());
  await members.getByRole("button", { name: "Remove" }).click();
  await expect(members.getByText("Ivy Invitee")).toHaveCount(0);
  await p2.goto("/jobs");
  await expect(p2).toHaveURL(/\/onboarding$/);
  await invitee.ctx.close();
});

test("new link replaces the old one; existing accounts log in to join; wrong email and other companies are refused", async ({
  page,
  browser,
}) => {
  // Someone with an account but no company yet, and the owner of another company.
  const existingEmail = uniqueEmail("existing");
  const existing = await newPage(browser);
  await signUp(existing.page, "Eve Existing", existingEmail);
  await existing.ctx.clearCookies();

  const other = await newPage(browser);
  const { email: otherOwnerEmail } = await signUpWithCompany(other.page, "Other Co");

  await signUpWithCompany(page, "Link Roofing");
  await page.goto("/team");
  const oldLink = await invite(page, existingEmail, "office");

  // New link: the old one stops working.
  const row = main(page).getByRole("list", { name: "Open invites" }).getByRole("listitem").filter({ hasText: existingEmail });
  await row.getByRole("button", { name: "New link" }).click();
  const box = row.getByLabel("Invite link");
  await expect(box).toHaveValue(/\/invite\//);
  const link = await box.inputValue();
  expect(link).not.toBe(oldLink);

  const p3 = existing.page;
  await p3.goto(oldLink);
  await expect(p3.getByRole("heading", { name: "This invite link doesn't work" })).toBeVisible();

  // Existing account: log in from the invite, come back to it, join.
  await p3.goto(link);
  await p3.getByRole("link", { name: "I already have an account" }).click();
  await field(p3, "Email").fill(existingEmail);
  await field(p3, "Password").fill(PASSWORD);
  await p3.getByRole("button", { name: "Log in" }).click();
  await expect(p3.getByRole("heading", { name: "Join Link Roofing" })).toBeVisible();
  await p3.getByRole("button", { name: "Join Link Roofing" }).click();
  await expect(p3).toHaveURL(/\/jobs$/);

  // Signed in with a different email: told to switch accounts.
  const strangerLink = await invite(page, uniqueEmail("stranger"), "crew");
  await other.page.goto(strangerLink);
  await expect(main(other.page).getByText(/This invite is for .*stranger/)).toBeVisible();
  await expect(main(other.page).getByRole("button", { name: /Join/ })).toHaveCount(0);

  // Already in another company: refused (no company switcher yet).
  const otherLink = await invite(page, otherOwnerEmail, "sales");
  await other.page.goto(otherLink);
  await expect(main(other.page).getByText(/already belongs to another company/)).toBeVisible();
  await expect(main(other.page).getByRole("button", { name: /Join/ })).toHaveCount(0);

  await existing.ctx.close();
  await other.ctx.close();
});

test("only owners and admins see team management", async ({ page, browser }) => {
  await signUpWithCompany(page, "Roles Roofing");
  await page.goto("/team");
  const email = uniqueEmail("office");
  const link = await invite(page, email, "office");
  // Owners can hand out the owner role (admins can't; see roles.test.ts and the DB tests).
  await expect(field(page, "Role").locator('option[value="owner"]')).toHaveCount(1);

  const office = await newPage(browser);
  await office.page.goto(link);
  await office.page.getByRole("link", { name: "Create account" }).click();
  await signUp(office.page, "Olive Office");
  await office.page.getByRole("button", { name: "Join Roles Roofing" }).click();
  await expect(office.page).toHaveURL(/\/jobs$/);

  await office.page.goto("/team");
  await expect(main(office.page).getByRole("list", { name: "Team members" }).getByText("Olive Office")).toBeVisible();
  await expect(main(office.page).getByRole("heading", { name: "Invite someone" })).toHaveCount(0);
  await expect(main(office.page).getByRole("combobox")).toHaveCount(0);
  await expect(main(office.page).getByRole("button", { name: "Remove" })).toHaveCount(0);
  await office.ctx.close();
});

test("phone numbers: the owner sets anyone's, crew set only their own", async ({ page, browser }) => {
  const { email: ownerEmail } = await signUpWithCompany(page, "Phone Roofing");
  const riley = await addCrewMember(ownerEmail, "Riley Crew");
  await page.goto("/team");
  const members = main(page).getByRole("list", { name: "Team members" });
  await members.getByRole("button", { name: "Add phone for Riley Crew" }).click();
  await field(page, "Mobile phone").fill("123");
  await page.getByRole("button", { name: "Save phone" }).click();
  await expect(members.getByText(/at least 7 digits/)).toBeVisible();
  await field(page, "Mobile phone").fill("5551234567");
  await page.getByRole("button", { name: "Save phone" }).click();
  await expect(members.getByRole("link", { name: "(555) 123-4567" })).toHaveAttribute("href", "tel:5551234567");

  // It shows on their crew too.
  await page.goto("/crews");
  await field(page, "Crew name").fill("Crew A");
  await page.getByRole("button", { name: "Add crew" }).click();
  const card = main(page).getByRole("listitem", { name: "Crew A", exact: true });
  await card.getByLabel("Add someone").selectOption({ label: "Riley Crew (Crew)" });
  await expect(card.getByRole("link", { name: "(555) 123-4567" })).toBeVisible();

  // Riley can change their own number but not the owner's.
  const crew = await newPage(browser);
  await crew.page.goto("/login");
  await field(crew.page, "Email").fill(riley.email);
  await field(crew.page, "Password").fill(PASSWORD);
  await crew.page.getByRole("button", { name: "Log in" }).click();
  await expect(crew.page).toHaveURL(/\/jobs$/);
  await crew.page.goto("/team");
  const theirs = main(crew.page).getByRole("list", { name: "Team members" });
  await expect(theirs.getByRole("button", { name: /phone for/ })).toHaveCount(1);
  await theirs.getByRole("button", { name: "Edit phone for Riley Crew" }).click();
  await field(crew.page, "Mobile phone").fill("");
  await crew.page.getByRole("button", { name: "Save phone" }).click();
  await expect(theirs.getByText("No phone number")).toBeVisible();
  await expect(theirs.getByRole("button", { name: "Add phone for Riley Crew" })).toBeVisible();
  await crew.ctx.close();
});
