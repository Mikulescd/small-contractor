import { expect, test, type Page } from "@playwright/test";

import { addDays, weekDays } from "../../src/lib/schedule/dates";
import { addCrewMember } from "./admin";
import { createContact, createJobFromContact, field, PASSWORD, signUpWithCompany } from "./helpers";

const main = (page: Page) => page.getByRole("main");
const region = (page: Page, name: string) => main(page).getByRole("region", { name, exact: true });
/** A Wednesday far enough ahead that it's never today. */
const wednesday = addDays(weekDays(new Date(Date.now() + 21 * 86_400_000).toISOString().slice(0, 10))[0], 3);

test("notices: the crew is told about new and changed work", async ({ page, browser, isMobile }) => {
  test.slow();
  const { email } = await signUpWithCompany(page, "Notice Co");
  const riley = await addCrewMember(email, "Riley Crew");

  await page.goto("/crews");
  await field(page, "Crew name").fill("Crew N");
  await page.getByRole("button", { name: "Add crew" }).click();
  const card = main(page).getByRole("listitem", { name: "Crew N", exact: true });
  await card.getByLabel("Add someone").selectOption({ label: "Riley Crew (Crew)" });
  await expect(card.getByRole("button", { name: "Take Riley Crew off Crew N" })).toBeVisible();

  await createContact(page, "Nora", "Ng", "9 Elm St");
  await createJobFromContact(page, "4000");
  const jobUrl = page.url();
  const schedule = region(page, "Schedule");
  await schedule.getByRole("button", { name: "Add work dates" }).click();
  const form = schedule.getByRole("form", { name: "Add work dates" });
  await form.getByLabel("Start date").fill(wednesday);
  await form.getByLabel("Arrival time").fill("07:30");
  await form.getByLabel("Crew", { exact: true }).selectOption({ label: "Crew N" });
  await form.getByRole("button", { name: "Save dates" }).click();
  await expect(schedule.getByRole("button", { name: "Change", exact: true })).toBeVisible();

  // The person who scheduled it isn't told.
  await page.goto("/notices");
  await expect(main(page).getByText("No notices yet.")).toBeVisible();

  const ctx = await browser.newContext({ ...(isMobile ? { viewport: { width: 375, height: 740 }, isMobile: true, hasTouch: true } : {}) });
  const crew = await ctx.newPage();
  await crew.goto("/login");
  await field(crew, "Email").fill(riley.email);
  await field(crew, "Password").fill(PASSWORD);
  await crew.getByRole("button", { name: "Log in" }).click();
  await expect(crew).toHaveURL(/\/jobs$/);

  const nav = crew.getByTestId(isMobile ? "bottom-nav" : "sidebar-nav");
  await expect(nav.getByTestId("unread-badge")).toHaveText("1");
  await nav.getByRole("link", { name: /Notices/ }).click();
  const list = main(crew).getByRole("list", { name: "Notices" });
  const notice = list.getByRole("button", { name: /^Unread: Scheduled, / });
  await expect(notice).toContainText(/Scheduled: \w{3}, \w{3} \d+, arriving 7:30 AM, Crew N/);
  expect(await crew.evaluate(() => document.documentElement.scrollWidth <= window.screen.width)).toBe(true);
  await crew.screenshot({ path: test.info().outputPath("notices.png"), fullPage: true });

  // Tapping it opens the job at that work visit and marks it read.
  await notice.click();
  await expect(crew).toHaveURL(new RegExp(`${jobUrl.replace(/.*\/jobs\//, "/jobs/")}#visit-`));
  await expect(nav.getByTestId("unread-badge")).toHaveCount(0);

  // The office changes the time; the crew hears about it.
  await page.goto(jobUrl);
  await schedule.getByRole("button", { name: "Change", exact: true }).click();
  await schedule.getByLabel("Arrival time").fill("09:00");
  await schedule.getByRole("button", { name: "Save dates" }).click();
  await expect(schedule.getByText(/9:00 AM/)).toBeVisible();

  await crew.goto("/notices");
  await expect(list.getByRole("button", { name: /^Unread: Changed, / })).toContainText("arriving 7:30 AM, Crew N → ");
  await expect(list.getByRole("button", { name: /^Scheduled, / })).toBeVisible();
  await main(crew).getByRole("button", { name: "Mark all read" }).click();
  await expect(list.getByRole("button", { name: /^Unread/ })).toHaveCount(0);
  await expect(nav.getByTestId("unread-badge")).toHaveCount(0);
  await ctx.close();
});
