import { expect, test, type Browser, type Page } from "@playwright/test";

import { addDays, formatDay, formatDays, weekDays } from "../../src/lib/schedule/dates";
import { addCrewMember } from "./admin";
import { createContact, createJobFromContact, field, PASSWORD, signUpWithCompany } from "./helpers";

const main = (page: Page) => page.getByRole("main");
const schedule = (page: Page) => main(page).getByRole("region", { name: "Schedule" });
const day = (page: Page, d: string) => main(page).getByRole("listitem", { name: formatDay(d), exact: true });

/** Monday of a week far enough ahead that "today" never falls in it. */
const monday = addDays(weekDays(new Date(Date.now() + 21 * 86_400_000).toISOString().slice(0, 10))[0], 1);
const tuesday = addDays(monday, 1);

async function logIn(browser: Browser, email: string) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto("/login");
  await field(page, "Email").fill(email);
  await field(page, "Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/jobs$/);
  return { ctx, page };
}

async function addCrew(page: Page, name: string) {
  await field(page, "Crew name").fill(name);
  await page.getByRole("button", { name: "Add crew" }).click();
  await expect(main(page).getByRole("listitem", { name, exact: true })).toBeVisible();
}

/** Creates a contact with a job and leaves the job page open. */
async function newJob(page: Page, first: string, street: string) {
  await createContact(page, first, "Evans", street);
  await createJobFromContact(page, "5000");
  return page.url();
}

async function expectFits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.screen.width)).toBe(true);
}

test("work dates on the job: warnings, stage, crew access, calendar and the crew's own schedule", async ({ page, browser, isMobile }) => {
  test.slow();
  const { email } = await signUpWithCompany(page, "Dates Co");
  const riley = await addCrewMember(email, "Riley Crew");
  await page.goto("/crews");
  await addCrew(page, "Crew A");
  await main(page).getByRole("listitem", { name: "Crew A", exact: true }).getByLabel("Add someone").selectOption({ label: "Riley Crew (Crew)" });
  await expect(main(page).getByRole("list", { name: "Crew A members" }).getByText("Riley Crew")).toBeVisible();

  const jobUrl = await newJob(page, "Dee", "1 Main St");

  // Add work dates.
  await schedule(page).getByRole("button", { name: "Add work dates" }).click();
  const form = schedule(page).getByRole("form", { name: "Add work dates" });
  await form.getByRole("button", { name: "Save dates" }).click();
  await expect(form.getByText("Pick a start date")).toBeVisible();
  await form.getByLabel("Start date").fill(tuesday);
  await form.getByLabel("Expected end").fill(monday);
  await form.getByRole("button", { name: "Save dates" }).click();
  await expect(form.getByText("The end can't be before the start")).toBeVisible();
  // Into the weekend: warned, then saved anyway.
  const saturday = addDays(monday, 5);
  await form.getByLabel("Expected end").fill(saturday);
  await form.getByLabel("Arrival time").fill("08:00");
  await form.getByLabel("Crew", { exact: true }).selectOption({ label: "Crew A" });
  await form.getByLabel("Notes for the crew").fill("Gate code 1234");
  await form.getByRole("button", { name: "Save dates" }).click();
  await expect(form.getByText(`This includes the weekend: ${formatDay(saturday)}.`)).toBeVisible();
  await form.getByRole("button", { name: "Save anyway" }).click();
  const dates = formatDays(tuesday, saturday);
  const visit = schedule(page).getByRole("listitem", { name: dates });
  await expect(visit.getByText("Crew A · Arrive 8:00 AM")).toBeVisible();
  await expect(main(page).getByRole("list", { name: "Crews on this job" }).getByText("Crew A")).toBeVisible();
  await expect(main(page).getByRole("list", { name: "Timeline" }).getByText(`Scheduled work: ${dates}, arriving 8:00 AM, Crew A`)).toBeVisible();
  await expectFits(page);

  // Inspections. The sales rep isn't set, so pick someone.
  await schedule(page).getByRole("button", { name: "Set inspections" }).click();
  const checks = schedule(page).getByRole("form", { name: "Inspection dates" });
  const nextMonday = addDays(monday, 7);
  await checks.getByLabel("Customer self-inspection").fill(monday);
  await checks.getByLabel("Final inspection date").fill(nextMonday);
  await checks.getByLabel("Final inspection time").fill("10:30");
  await checks.getByLabel("Who does it with the customer").selectOption({ label: "Pat Roofer" });
  await checks.getByRole("button", { name: "Save inspections" }).click();
  await expect(schedule(page).getByText(`${formatDay(nextMonday)}, 10:30 AM`)).toBeVisible();
  await expect(schedule(page).getByText("With Pat Roofer")).toBeVisible();

  // A second job for the same crew on the same days: warned about the double booking.
  await newJob(page, "Finn", "2 Side St");
  await schedule(page).getByRole("button", { name: "Add work dates" }).click();
  await form.getByLabel("Start date").fill(tuesday);
  await form.getByLabel("Crew", { exact: true }).selectOption({ label: "Crew A" });
  await form.getByRole("button", { name: "Save dates" }).click();
  await expect(form.getByText(new RegExp(`^Crew A is already booked ${dates} on .*1 Main St`))).toBeVisible();
  await form.getByRole("button", { name: "Cancel" }).click();

  // Week and month on the calendar.
  await page.goto(`/calendar?view=week&date=${monday}`);
  await expect(day(page, tuesday).getByText("Crew A · 8:00 AM")).toBeVisible();
  await expect(day(page, saturday).getByText(/1 Main St/)).toBeVisible();
  await expect(day(page, monday).getByText("Customer self-inspection")).toBeVisible();
  await expectFits(page);
  await main(page).getByLabel("Show crew").selectOption({ label: "No crew yet" });
  await expect(page).toHaveURL(/crew=none/);
  await expect(main(page).getByText("Crew A · 8:00 AM")).toHaveCount(0);
  await main(page).getByRole("link", { name: "Month", exact: true }).click();
  await expect(page).toHaveURL(/view=month.*crew=none/);
  await main(page).getByLabel("Show crew").selectOption({ label: "All crews" });
  await expect(main(page).getByRole("link", { name: `${formatDay(tuesday)}, 1 scheduled` })).toBeVisible();
  await expectFits(page);
  if (!isMobile) await expect(day(page, tuesday).getByRole("link", { name: /Dee Evans/ })).toBeVisible();
  await main(page).getByRole("link", { name: `${formatDay(tuesday)}, 1 scheduled` }).click();
  await expect(main(page).getByRole("list", { name: "Week" })).toBeVisible();

  // The crew member sees their schedule and the dates, and can't change them.
  const crew = await logIn(browser, riley.email);
  await crew.page.goto("/calendar");
  await expect(crew.page.getByRole("heading", { name: "My schedule" })).toBeVisible();
  await expect(main(crew.page).getByText("Nothing scheduled today.")).toBeVisible();
  const next = main(crew.page).getByRole("region", { name: "Coming up" });
  await expect(next.getByText(dates)).toBeVisible();
  await expect(next.getByText("Crew A · Arrive 8:00 AM")).toBeVisible();
  await expect(next.getByText("Gate code 1234")).toBeVisible();
  await expect(next.getByRole("link", { name: "Directions" })).toHaveAttribute("href", /google\.com\/maps/);
  await expect(main(crew.page).getByRole("navigation", { name: "Calendar view" })).toHaveCount(0);
  await expectFits(crew.page);
  await next.getByRole("link", { name: "Open job" }).click();
  await expect(crew.page).toHaveURL(jobUrl);
  await expect(schedule(crew.page).getByText(dates)).toBeVisible();
  await expect(schedule(crew.page).getByRole("button")).toHaveCount(0);

  // Removing it clears both places.
  await page.goto(jobUrl);
  page.once("dialog", (d) => d.accept());
  await visit.getByRole("button", { name: "Remove" }).click();
  await expect(schedule(page).getByText("No work dates yet.")).toBeVisible();
  await expect(async () => {
    await crew.page.goto("/calendar");
    await expect(main(crew.page).getByText("Nothing else scheduled yet.")).toBeVisible({ timeout: 1_000 });
  }).toPass();
  await crew.ctx.close();
});

test("a signed job waits under Needs dates; picking dates moves it to Scheduled", async ({ page, isMobile }) => {
  await signUpWithCompany(page, "Needs Co");
  const jobUrl = await newJob(page, "Dee", "1 Main St");
  await page.goto("/calendar");
  await expect(main(page).getByRole("list", { name: "Jobs that need dates" })).toHaveCount(0); // still a lead
  await page.goto(jobUrl);
  const stage = main(page).getByRole("region", { name: "Stage" });
  await stage.getByRole("button", { name: "Signed", exact: true }).click();
  await expect(main(page).getByRole("list", { name: "Timeline" }).getByText("Signed", { exact: true })).toBeVisible();

  await page.goto(`/calendar?view=week&date=${monday}`);
  const waiting = main(page).getByRole("list", { name: "Jobs that need dates" }).getByRole("button", { name: /1 Main St/ });
  const form = main(page).getByRole("form", { name: "Add work dates" });
  if (isMobile) {
    await waiting.click();
    await form.getByLabel("Start date").fill(tuesday);
  } else {
    await waiting.dragTo(day(page, tuesday));
    await expect(form.getByLabel("Start date")).toHaveValue(tuesday);
  }
  await form.getByRole("button", { name: "Save dates" }).click();
  const card = day(page, tuesday).getByRole("link", { name: /1 Main St/ });
  await expect(card).toBeVisible();
  await expect(main(page).getByRole("list", { name: "Jobs that need dates" })).toHaveCount(0);

  if (!isMobile) {
    // Drag to another weekday, then onto a Saturday and change your mind.
    const thursday = addDays(monday, 3);
    // The card moves right away; reloading before the save lands would undo it.
    const saved = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/calendar"));
    await card.dragTo(day(page, thursday));
    const moved = day(page, thursday).getByRole("link", { name: /1 Main St/ });
    await expect(moved).toBeVisible();
    await (await saved).finished();
    await page.reload();
    await expect(moved).toBeVisible();
    page.once("dialog", (d) => {
      expect(d.message()).toContain("This includes the weekend");
      void d.dismiss();
    });
    await moved.dragTo(day(page, addDays(monday, 5)));
    await expect(moved).toBeVisible();
  }

  await page.goto(jobUrl);
  await expect(main(page).getByRole("list", { name: "Timeline" }).getByText(/Moved from Signed to Scheduled/)).toBeVisible();
});

test("a crew listed on a job counts as booked for its dates without a crew", async ({ page }) => {
  await signUpWithCompany(page, "Gap Co");
  await page.goto("/crews");
  await addCrew(page, "Crew A");
  const addDates = async () => {
    await schedule(page).getByRole("button", { name: "Add work dates" }).click();
    const form = schedule(page).getByRole("form", { name: "Add work dates" });
    await form.getByLabel("Start date").fill(tuesday);
    await form.getByLabel("Crew", { exact: true }).selectOption({ label: "No crew yet" });
    await form.getByRole("button", { name: "Save dates" }).click();
    return form;
  };
  const addCrewToJob = async () => {
    await main(page).getByRole("combobox", { name: "Assign a crew" }).selectOption({ label: "Crew A" });
    await main(page).getByRole("button", { name: "Add crew" }).click();
  };
  const onJob = main(page).getByRole("list", { name: "Crews on this job" });
  const saved = schedule(page).getByRole("listitem", { name: formatDay(tuesday) });

  // First job: dates without a crew, then the crew under Crews. Nothing to clash with.
  await newJob(page, "Dee", "1 Main St");
  await addDates();
  await expect(saved).toBeVisible();
  await addCrewToJob();
  await expect(onJob.getByText("Crew A")).toBeVisible();

  // Second job, same day: adding the crew warns, and cancelling doesn't add it.
  const secondUrl = await newJob(page, "Finn", "2 Side St");
  await addDates();
  await expect(saved).toBeVisible();
  const messages: string[] = [];
  page.once("dialog", (d) => {
    messages.push(d.message());
    void d.dismiss();
  });
  await addCrewToJob();
  await expect.poll(() => messages.length).toBe(1);
  expect(messages[0]).toMatch(new RegExp(`Crew A is already booked ${formatDay(tuesday)} on .*1 Main St`));
  await page.goto(secondUrl);
  await expect(main(page).getByText("No crew on this job yet.")).toBeVisible();
  page.once("dialog", (d) => void d.accept());
  await addCrewToJob();
  await expect(onJob.getByText("Crew A")).toBeVisible();

  // Third job with the crew on it already: dates without a crew warn about both other jobs.
  await newJob(page, "Gus", "3 Far St");
  await addCrewToJob(); // no dates yet, so no warning
  await expect(onJob.getByText("Crew A")).toBeVisible();
  const form = await addDates();
  await expect(form.getByText(/Crew A is already booked .*1 Main St/)).toBeVisible();
  await expect(form.getByText(/Crew A is already booked .*2 Side St/)).toBeVisible();
  await form.getByRole("button", { name: "Save anyway" }).click();
  await expect(saved).toBeVisible();
});

test("the owner decides who schedules", async ({ page }) => {
  await signUpWithCompany(page, "Switch Co");
  await page.goto("/settings");
  await main(page).getByText("User permissions", { exact: true }).click();
  const toggle = (role: string) => main(page).getByRole("switch", { name: `${role}: Schedule work and inspections` });
  await expect(toggle("Office")).toBeChecked();
  await expect(toggle("Sales")).not.toBeChecked();
  await expect(toggle("Crew")).toHaveCount(0);
  await toggle("Sales").click();
  await expect(toggle("Sales")).toBeChecked();
});
