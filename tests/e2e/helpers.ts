import { expect, type Page } from "@playwright/test";

export const PASSWORD = "correct-horse-1";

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
