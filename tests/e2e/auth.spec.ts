import { expect, test, type Page } from "@playwright/test";

function uniqueEmail() {
  return `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

const PASSWORD = "correct-horse-1";

async function expectAppShell(page: Page, isMobile: boolean) {
  // Only the visible nav is in the accessibility tree, so there's exactly one "Main" nav.
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav).toBeVisible();
  for (const label of ["Jobs", "Contacts", "Calendar", "More"]) {
    await expect(nav.getByRole("link", { name: label })).toBeVisible();
  }
  await expect(page.getByTestId(isMobile ? "bottom-nav" : "sidebar-nav")).toBeVisible();
  await expect(page.getByTestId(isMobile ? "sidebar-nav" : "bottom-nav")).toBeHidden();
}

test("signed-out visitors are sent to login, and / goes there too", async ({ page }) => {
  await page.goto("/contacts");
  await expect(page).toHaveURL(/\/login\?next=%2Fcontacts$/);
  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
});

test("form validation shows inline errors", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Email").fill("not-an-email");
  await page.getByLabel("Password").fill("short");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Enter your name")).toBeVisible();
  await expect(page.getByText("Enter a valid email address")).toBeVisible();
  await expect(page.getByText("Use at least 8 characters")).toBeVisible();
});

test("sign up, create company, navigate, log out, log back in", async ({ page }, testInfo) => {
  const isMobile = testInfo.project.name === "mobile";
  const email = uniqueEmail();

  // Sign up → onboarding
  await page.goto("/signup");
  await page.getByLabel("Your name").fill("Pat Roofer");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);

  // Name carries over from signup; app pages redirect here until a company exists.
  await expect(page.getByLabel("Your name")).toHaveValue("Pat Roofer");
  await page.goto("/jobs");
  await expect(page).toHaveURL(/\/onboarding$/);

  // Create company → jobs
  await page.getByLabel("Company name").fill("Summit Roofing");
  await page.getByRole("button", { name: "Create company" }).click();
  await expect(page).toHaveURL(/\/jobs$/);
  await expect(page.getByRole("heading", { name: "Jobs" })).toBeVisible();
  await expectAppShell(page, isMobile);

  // Navigate with the visible nav
  const nav = page.getByRole("navigation", { name: "Main" });
  await nav.getByRole("link", { name: "Contacts" }).click();
  await expect(page.getByRole("heading", { name: "Contacts" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Contacts" })).toHaveAttribute("aria-current", "page");
  await nav.getByRole("link", { name: "More" }).click();
  await expect(page.getByRole("heading", { name: "More" })).toBeVisible();
  await expect(page.getByRole("main").getByText("Summit Roofing")).toBeVisible();
  await expect(page.getByRole("main").getByText("Owner", { exact: true })).toBeVisible();

  // Signed-in users can't see login, and onboarding sends them back to the app
  await page.goto("/login");
  await expect(page).toHaveURL(/\/jobs$/);
  await page.goto("/onboarding");
  await expect(page).toHaveURL(/\/jobs$/);

  // Log out (More page button is visible on both layouts)
  await page.goto("/more");
  await page.getByRole("main").getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/jobs");
  await expect(page).toHaveURL(/\/login/);

  // Wrong password, then right password → back to where they were going
  await page.goto("/login?next=%2Fcalendar");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("wrong-password");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Email or password is incorrect." })).toBeVisible();
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/calendar$/);
  await expect(page.getByRole("heading", { name: "Calendar" })).toBeVisible();
});

test("login ignores off-site redirect targets", async ({ page }) => {
  const email = uniqueEmail();
  await page.goto("/signup");
  await page.getByLabel("Your name").fill("Redirect Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.context().clearCookies();

  await page.goto("/login?next=%2F%2Fevil.example.com");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  // Falls back to /jobs, which sends a company-less user to onboarding — never off-site.
  await expect(page).toHaveURL(/localhost:\d+\/onboarding$/);
});
