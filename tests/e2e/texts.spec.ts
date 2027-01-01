import { expect, test, type Page } from "@playwright/test";

import { addDays, formatLongDay, weekDays } from "../../src/lib/schedule/dates";
import { addCrewMember } from "./admin";
import { createContact, createJobFromContact, field, PASSWORD, signUpWithCompany } from "./helpers";

const main = (page: Page) => page.getByRole("main");
const region = (page: Page, name: string) => main(page).getByRole("region", { name, exact: true });
/** A Tuesday far enough ahead that it's never today. */
const tuesday = addDays(weekDays(new Date(Date.now() + 21 * 86_400_000).toISOString().slice(0, 10))[0], 2);

async function expectFits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.screen.width)).toBe(true);
}

/** The page would hand the link to the phone's messaging app. Here, just let the click count. */
async function openText(page: Page, label: string) {
  const link = main(page).getByRole("region", { name: label }).getByRole("link", { name: "Open text" });
  await link.evaluate((a) => a.addEventListener("click", (e) => e.preventDefault()));
  await link.click();
}

test("tap to text: wording, who gets it, and the leader's own button", async ({ page, browser }) => {
  test.slow();
  const { email } = await signUpWithCompany(page, "Text Co");
  const riley = await addCrewMember(email, "Riley Crew");

  // The wording starts filled in. A typo is refused; buttons add details; it can be restored.
  await page.goto("/settings");
  await main(page).getByText("Crew settings", { exact: true }).click();
  const crewWording = region(page, "Crew members");
  const box = crewWording.getByRole("textbox", { name: "Crew members" });
  await expect(box).toHaveValue(/^You're scheduled \{scheduled day\}\./);
  await expect(region(page, "Sales rep and crew leader").getByRole("group", { name: "Sample" })).toContainText(
    "Reminder: Jane Smith, 12 Oak St, Denver, CO. Crew A is scheduled Monday, January 5 at 7:30 AM.",
  );
  await box.fill("Hi {custmer name}");
  await crewWording.getByRole("button", { name: "Save wording" }).click();
  await expect(crewWording.getByRole("alert")).toContainText("{custmer name} isn't a job detail");
  await box.fill("Team: be at {job address}, ");
  await crewWording.getByRole("button", { name: "+ start time" }).click();
  await expect(box).toHaveValue("Team: be at {job address}, {start time}");
  await expect(crewWording.getByRole("group", { name: "Sample" })).toHaveText("Team: be at 12 Oak St, Denver, CO, 7:30 AM");
  await expectFits(page);
  await page.screenshot({ path: test.info().outputPath("wording.png"), fullPage: true });
  await crewWording.getByRole("button", { name: "Save wording" }).click();
  await expect(crewWording.getByRole("status")).toHaveText("Saved.");
  await expect(crewWording.getByRole("button", { name: "Restore original wording" })).toBeVisible();

  // A phone for the leader, then a crew with two people who don't log in.
  await page.goto("/team");
  await main(page).getByRole("button", { name: "Add phone for Riley Crew" }).click();
  await field(page, "Mobile phone").fill("5551110001");
  await page.getByRole("button", { name: "Save phone" }).click();
  await expect(main(page).getByText("(555) 111-0001")).toBeVisible();
  await page.goto("/crews");
  await field(page, "Crew name").fill("Crew A");
  await page.getByRole("button", { name: "Add crew" }).click();
  const card = main(page).getByRole("listitem", { name: "Crew A", exact: true });
  await expect(card).toBeVisible();
  for (const [name, label, value] of [
    ["Wes Worker", "Mobile phone", "5551110002"],
    ["Nia Nophone", "Email", "nia@example.com"],
  ]) {
    const add = main(page).getByRole("form", { name: "Add a person" });
    await add.getByLabel("Name").fill(name);
    await add.getByLabel(label).fill(value);
    await add.getByRole("button", { name: "Add person" }).click();
    await expect(main(page).getByRole("list", { name: "People without a login" }).getByRole("listitem", { name })).toBeVisible();
  }
  for (const person of ["Riley Crew (Crew)", "Wes Worker (No login)", "Nia Nophone (No login)"]) {
    await card.getByLabel("Add someone").selectOption({ label: person });
    await expect(card.getByRole("button", { name: `Take ${person.split(" (")[0]} off Crew A` })).toBeVisible();
  }
  await card.getByLabel("Leader").selectOption({ label: "Riley Crew" });
  await expect(card.getByText("· Leader")).toBeVisible();

  // The job: who is reminded, and work dates.
  await createContact(page, "Dee", "Evans", "1 Main St");
  await createJobFromContact(page, "5000");
  const jobUrl = page.url();
  await expect(region(page, "Details").getByText("Owners")).toBeVisible();
  await main(page).getByRole("link", { name: "Edit", exact: true }).click();
  await field(page, "Who texts the sales rep and crew leader").selectOption({ label: "All office staff" });
  await expectFits(page);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(jobUrl);
  await expect(region(page, "Details").getByText("All office staff")).toBeVisible();
  const schedule = region(page, "Schedule");
  await schedule.getByRole("button", { name: "Add work dates" }).click();
  const form = schedule.getByRole("form", { name: "Add work dates" });
  await form.getByLabel("Start date").fill(tuesday);
  await form.getByLabel("Arrival time").fill("07:30");
  await form.getByLabel("Crew", { exact: true }).selectOption({ label: "Crew A" });
  await form.getByRole("button", { name: "Save dates" }).click();

  // The office text to the sales rep and leader.
  await schedule.getByRole("button", { name: "Text sales rep and crew leader" }).click();
  const leaders = region(page, "Text sales rep and crew leader");
  await expect(leaders.getByRole("list", { name: "Who gets it" })).toHaveText(/^Riley Crew\(555\) 111-0001$/);
  await expect(leaders.getByRole("group", { name: "Message" })).toHaveText(
    `Reminder: Dee Evans, 1 Main St, Denver. Crew A is scheduled ${formatLongDay(tuesday)} at 7:30 AM. ` +
      `Project start date: ${formatLongDay(tuesday)}. Sales rep: to be confirmed. Crew leader: Riley Crew.`,
  );
  await leaders.getByRole("button", { name: "Close" }).click();

  // The crew text uses the company's wording, and says who has no number.
  await schedule.getByRole("button", { name: "Text crew" }).click();
  const crewText = region(page, "Text crew");
  await expect(crewText.getByText("Nia Nophone")).toBeVisible();
  await expect(crewText.getByText("No phone number, won't get this")).toHaveCount(1);
  await expect(crewText.getByRole("group", { name: "Message" })).toHaveText("Team: be at 1 Main St, Denver, 7:30 AM");
  const href = (await crewText.getByRole("link", { name: "Open text" }).getAttribute("href"))!;
  expect(href).toMatch(/^sms:/);
  expect(href).toContain("5551110001,5551110002");
  expect(href).toContain(`body=${encodeURIComponent("Team: be at 1 Main St, Denver, 7:30 AM")}`);
  await expectFits(page);
  await schedule.screenshot({ path: test.info().outputPath("text-crew.png") });
  await openText(page, "Text crew");
  await expect(crewText.getByText(/Text opened by Pat Roofer/)).toBeVisible();

  // Changing the dates afterwards is pointed out.
  await crewText.getByRole("button", { name: "Close" }).click();
  await schedule.getByRole("button", { name: "Change", exact: true }).click();
  await schedule.getByLabel("Arrival time").fill("09:00");
  await schedule.getByRole("button", { name: "Save dates" }).click();
  await expect(schedule.getByText(/Text opened by Pat Roofer.*These work dates were changed after that/)).toBeVisible();

  // The leader texts only the crew, from My schedule, and isn't in their own text.
  const ctx = await browser.newContext();
  const crew = await ctx.newPage();
  await crew.goto("/login");
  await field(crew, "Email").fill(riley.email);
  await field(crew, "Password").fill(PASSWORD);
  await crew.getByRole("button", { name: "Log in" }).click();
  await expect(crew).toHaveURL(/\/jobs$/);
  await crew.goto("/calendar");
  await expect(main(crew).getByRole("button", { name: "Text sales rep and crew leader" })).toHaveCount(0);
  await main(crew).getByRole("button", { name: "Text crew" }).click();
  const theirs = region(crew, "Text crew");
  await expect(theirs.getByText("Wes Worker")).toBeVisible();
  await expect(theirs.getByRole("list", { name: "Who gets it" }).getByText("Riley Crew")).toHaveCount(0);
  await openText(crew, "Text crew");
  await expect(theirs.getByText(/Text opened by Riley Crew/)).toBeVisible();
  await expectFits(crew);
  await ctx.close();

  // Back to the starting wording.
  await page.goto("/settings");
  await main(page).getByText("Crew settings", { exact: true }).click();
  await expect(box).toHaveValue("Team: be at {job address}, {start time}");
  await crewWording.getByRole("button", { name: "Restore original wording" }).click();
  await crewWording.getByRole("button", { name: "Save wording" }).click();
  await expect(crewWording.getByRole("status")).toHaveText("Saved.");
  await page.reload();
  await main(page).getByText("Crew settings", { exact: true }).click();
  await expect(box).toHaveValue(/^You're scheduled \{scheduled day\}\./);
});
