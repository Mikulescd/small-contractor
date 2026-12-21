import { expect, test, type Page } from "@playwright/test";

import { signUpWithCompany } from "./helpers";

const main = (page: Page) => page.getByRole("main");

test("phone notices: the company picks which kinds, each person turns them on per device", async ({ page, context }) => {
  await signUpWithCompany(page, "Push Co");

  // Crew settings: every kind starts on; switching one off sticks.
  await page.goto("/settings");
  await main(page).getByText("Crew settings", { exact: true }).click();
  const kinds = main(page).getByRole("list", { name: "Kinds of phone notices" });
  await expect(kinds.getByRole("switch")).toHaveCount(11);
  for (const s of await kinds.getByRole("switch").all()) await expect(s).toHaveAttribute("aria-checked", "true");
  const reminder = kinds.getByRole("switch", { name: "Phone notices: Reminder" });
  await reminder.click();
  await expect(reminder).toHaveAttribute("aria-checked", "false");
  await page.reload();
  await main(page).getByText("Crew settings", { exact: true }).click();
  await expect(reminder).toHaveAttribute("aria-checked", "false");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.screen.width)).toBe(true);
  await kinds.screenshot({ path: test.info().outputPath("kinds.png") });
  await reminder.click();
  await expect(reminder).toHaveAttribute("aria-checked", "true");

  // The Notices page offers phone notices for this device. (Headless browsers always report
  // notices as blocked, so act like a browser that hasn't asked yet.)
  await context.addInitScript(() => Object.defineProperty(Notification, "permission", { get: () => "default" }));
  await page.goto("/notices");
  const section = main(page).getByRole("region", { name: "Phone notices" });
  await expect(section.getByRole("button", { name: "Turn on phone notices" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.screen.width)).toBe(true);
  await page.screenshot({ path: test.info().outputPath("notices-phone.png"), fullPage: true });

  // The app can be added to a Home Screen.
  const manifest = await (await page.request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ name: "ContractorCRM", display: "standalone", start_url: "/jobs" });
  expect((await page.request.get("/sw.js")).headers()["content-type"]).toContain("javascript");
  expect((await page.request.get("/icons/icon-192.png")).status()).toBe(200);
});

test("the push route refuses callers without the shared secret", async ({ request }) => {
  const res = await request.post("/api/push/send", { data: { notice: {}, subscriptions: [] }, maxRedirects: 0 });
  expect(res.status()).toBe(401);
});
