import { expect, type Page } from "@playwright/test";

export const PASSWORD = "correct-horse-1";

/** Tiny valid PNG (2x2, red) that the browser can decode and resize. */
export const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAE0lEQVR4nGP4z8DwnwGM/zMwAAAf7gP9NRsAMwAAAABJRU5ErkJggg==",
  "base64",
);

export function uniqueEmail(prefix = "e2e") {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

/** Sign up a new user and create their company. Ends on /jobs. */
export async function signUpWithCompany(page: Page, companyName = "Summit Roofing") {
  const email = uniqueEmail();
  await page.goto("/signup");
  await field(page, "Your name").fill("Pat Roofer");
  await field(page, "Email").fill(email);
  await field(page, "Password").fill(PASSWORD);
  await field(page, "Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await field(page, "Company name").fill(companyName);
  await page.getByRole("button", { name: "Create company" }).click();
  await expect(page).toHaveURL(/\/jobs$/);
  return { email };
}

/**
 * A visible text field by its label. Prefer this over getByLabel: Next.js keeps the previous
 * page mounted but hidden, and getByLabel also matches inputs on that hidden page.
 */
export function field(page: Page, label: string) {
  return page.getByLabel(label, { exact: true }).filter({ visible: true });
}

/** Create a contact with one address through the UI. Ends on the contact page. */
export async function createContact(page: Page, first: string, last: string, street?: string) {
  await page.goto("/contacts/new");
  await field(page, "First name").fill(first);
  await field(page, "Last name").fill(last);
  await field(page, "Phone").fill("555 123 4567");
  if (street) {
    await field(page, "Street").fill(street);
    await field(page, "City").fill("Denver");
  }
  await page.getByRole("button", { name: "Save contact" }).click();
  await expect(page.getByRole("heading", { name: `${first} ${last}` })).toBeVisible();
}

/** From a contact page: create a job with just a value. Ends on the job page. */
export async function createJobFromContact(page: Page, value: string) {
  await page.getByRole("main").getByRole("link", { name: "New job" }).click();
  await expect(page.getByRole("heading", { name: "New job" })).toBeVisible();
  await field(page, "Estimated value ($)").fill(value);
  await page.getByRole("button", { name: "Create job" }).click();
  await expect(page).toHaveURL(/\/jobs\/[0-9a-f-]{36}$/);
}
