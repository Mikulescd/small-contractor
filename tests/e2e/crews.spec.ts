import { expect, test, type Browser, type Page } from "@playwright/test";

import { addCrewMember } from "./admin";
import { createContact, createJobFromContact, field, PASSWORD, signUpWithCompany } from "./helpers";

const main = (page: Page) => page.getByRole("main");
const crewCard = (page: Page, name: string) => main(page).getByRole("listitem", { name, exact: true });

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
}

async function addToCrew(page: Page, crew: string, person: string) {
  await crewCard(page, crew).getByLabel("Add someone").selectOption({ label: `${person} (Crew)` });
  await expect(crewCard(page, crew).getByRole("list").getByText(person)).toBeVisible();
}

test("a crew on a job opens it to the crew's members, and only while they're on the crew", async ({ page, browser }) => {
  const { email: ownerEmail } = await signUpWithCompany(page, "Crews Co");
  const riley = await addCrewMember(ownerEmail, "Riley Crew");
  await addCrewMember(ownerEmail, "Sam Crew");
  await createContact(page, "Dee", "Evans", "1 Main St");
  await createJobFromContact(page, "5000");
  const jobUrl = page.url();
  await page.goto("/contacts");
  await createContact(page, "Finn", "Gray", "2 Side St");
  await createJobFromContact(page, "6000");
  const otherUrl = page.url();

  // Set up two crews; Riley is on both and leads the first.
  await page.goto("/more");
  await main(page).getByRole("link", { name: "Crews" }).click();
  await expect(page.getByRole("heading", { name: "Crews", exact: true })).toBeVisible();
  await expect(main(page).getByText("No crews yet.")).toBeVisible();
  await addCrew(page, "Crew A");
  await expect(crewCard(page, "Crew A")).toBeVisible();
  await expect(field(page, "Crew name")).toHaveValue("");
  await addCrew(page, "crew a");
  await expect(main(page).getByText("You already have a crew with that name.")).toBeVisible();
  await addCrew(page, "Crew B");
  await expect(crewCard(page, "Crew B")).toBeVisible();
  await addToCrew(page, "Crew A", "Riley Crew");
  await addToCrew(page, "Crew A", "Sam Crew");
  await addToCrew(page, "Crew B", "Riley Crew");
  await crewCard(page, "Crew A").getByLabel("Leader").selectOption({ label: "Riley Crew" });
  await expect(crewCard(page, "Crew A").getByText("· Leader")).toBeVisible();
  // Nothing sticks out sideways on a phone.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.screen.width)).toBe(true);

  const crew = await logIn(browser, riley.email);
  await expect(main(crew.page).getByText("Replacement – 1 Main St")).toHaveCount(0);

  // Put Crew A on the first job.
  await page.goto(jobUrl);
  await main(page).getByRole("combobox", { name: "Assign a crew" }).selectOption({ label: "Crew A" });
  await main(page).getByRole("button", { name: "Add crew" }).click();
  const onJob = main(page).getByRole("list", { name: "Crews on this job" });
  await expect(onJob.getByText("Crew A")).toBeVisible();
  await expect(onJob.getByText("Riley Crew (leader)")).toBeVisible();

  // Riley sees that job, with the crew's name, and can open it but not change crews.
  await crew.page.reload();
  await expect(main(crew.page).getByText("Replacement – 1 Main St")).toBeVisible();
  await expect(main(crew.page).getByText("Crew A")).toBeVisible();
  await expect(main(crew.page).getByText("Replacement – 2 Side St")).toHaveCount(0);
  await crew.page.goto(jobUrl);
  await expect(main(crew.page).getByRole("list", { name: "Crews on this job" }).getByText("Crew A")).toBeVisible();
  await expect(main(crew.page).getByRole("combobox", { name: "Assign a crew" })).toHaveCount(0);
  await expect(main(crew.page).getByRole("button", { name: "Take Crew A off this job" })).toHaveCount(0);
  await crew.page.goto(otherUrl);
  await expect(crew.page.getByRole("heading", { name: "Not found" })).toBeVisible();
  await crew.page.goto("/crews");
  await expect(crewCard(crew.page, "Crew A").getByText("You're on this crew")).toBeVisible();
  await expect(main(crew.page).getByRole("button")).toHaveCount(0);
  await expect(main(crew.page).getByRole("combobox")).toHaveCount(0);

  // Off the crew: the job is gone, and the crew has no leader.
  await page.goto("/crews");
  await crewCard(page, "Crew A").getByRole("button", { name: "Take Riley Crew off Crew A" }).click();
  await expect(crewCard(page, "Crew A").getByRole("list").getByText("Riley Crew")).toHaveCount(0);
  await expect(crewCard(page, "Crew A").getByText("· Leader")).toHaveCount(0);
  await crew.page.goto(jobUrl);
  await expect(crew.page.getByRole("heading", { name: "Not found" })).toBeVisible();
  await crew.ctx.close();
});

test("rename and retire a crew; retired crews stay on their jobs but can't take new ones", async ({ page }) => {
  await signUpWithCompany(page, "Retire Co");
  await page.goto("/crews");
  await addCrew(page, "Gutters");
  await crewCard(page, "Gutters").getByRole("button", { name: "Rename" }).click();
  await field(page, "New crew name").fill("Gutter crew");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(crewCard(page, "Gutter crew")).toBeVisible();

  await createContact(page, "Dee", "Evans", "1 Main St");
  await createJobFromContact(page, "5000");
  const jobUrl = page.url();
  await main(page).getByRole("combobox", { name: "Assign a crew" }).selectOption({ label: "Gutter crew" });
  await main(page).getByRole("button", { name: "Add crew" }).click();
  const onJob = main(page).getByRole("list", { name: "Crews on this job" });
  await expect(onJob.getByText("Gutter crew")).toBeVisible();

  await page.goto("/crews");
  page.once("dialog", (d) => d.accept());
  await crewCard(page, "Gutter crew").getByRole("button", { name: "Retire" }).click();
  await expect(main(page).getByRole("list", { name: "Retired crews" }).getByText("Gutter crew")).toBeVisible();

  await page.goto(jobUrl);
  await expect(onJob.getByText("(retired)")).toBeVisible();
  await main(page).getByRole("button", { name: "Take Gutter crew off this job" }).click();
  await expect(main(page).getByText("No crew on this job yet.")).toBeVisible();
  await expect(main(page).getByRole("combobox", { name: "Assign a crew" })).toHaveCount(0);

  await page.goto("/crews");
  await crewCard(page, "Gutter crew").getByRole("button", { name: "Bring back" }).click();
  await expect(main(page).getByRole("list", { name: "Crews", exact: true }).getByText("Gutter crew")).toBeVisible();
});

test("long crew and people's names don't stretch the pages past the screen", async ({ page }) => {
  const { email } = await signUpWithCompany(page, "Long Co");
  const person = "Maximiliana Featherstonehaugh-Cholmondeley";
  const crewName = "The Northside Residential Tear-Off And Replacement Crew";
  await addCrewMember(email, person);
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.screen.width);

  await page.goto("/crews");
  await addCrew(page, crewName);
  await addToCrew(page, crewName, person);
  expect(await fits()).toBe(true);

  await createContact(page, "Dee", "Evans", "1 Main St");
  await createJobFromContact(page, "5000");
  await expect(main(page).getByRole("combobox", { name: "Assign someone" })).toBeVisible();
  expect(await fits()).toBe(true);
  await main(page).getByRole("combobox", { name: "Assign a crew" }).selectOption({ label: crewName });
  await main(page).getByRole("button", { name: "Add crew" }).click();
  await expect(main(page).getByRole("list", { name: "Crews on this job" }).getByText(person)).toBeVisible();
  expect(await fits()).toBe(true);
  await main(page).getByRole("region", { name: "Crews" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath("job.png") });
  await page.goto("/jobs");
  await expect(main(page).getByText(crewName)).toBeVisible();
  expect(await fits()).toBe(true);
});

test("someone without a login can be on crews, lead one, and show on the job", async ({ page }) => {
  await signUpWithCompany(page, "Workers Co");
  await page.goto("/crews");
  await addCrew(page, "Crew A");
  await expect(crewCard(page, "Crew A")).toBeVisible();

  // Name plus a phone or an email.
  const add = main(page).getByRole("form", { name: "Add a person" });
  await add.getByLabel("Name").fill("Wes Worker");
  await add.getByRole("button", { name: "Add person" }).click();
  await expect(add.getByText("Enter a phone number or an email")).toBeVisible();
  await add.getByLabel("Mobile phone").fill("5551234567");
  await add.getByLabel("Email").fill("Wes@Example.com");
  await add.getByRole("button", { name: "Add person" }).click();
  const wes = main(page).getByRole("list", { name: "People without a login" }).getByRole("listitem", { name: "Wes Worker" });
  await expect(wes.getByText("(555) 123-4567")).toBeVisible();
  await expect(wes.getByText("wes@example.com")).toBeVisible();
  await expect(add.getByLabel("Name")).toHaveValue("");

  await crewCard(page, "Crew A").getByLabel("Add someone").selectOption({ label: "Wes Worker (No login)" });
  const onCrew = crewCard(page, "Crew A").getByRole("list");
  await expect(onCrew.getByRole("link", { name: "(555) 123-4567" })).toHaveAttribute("href", "tel:5551234567");

  // They can't lead until an owner or admin allows it in Crew settings.
  await expect(crewCard(page, "Crew A").getByText(/People without a login can't be the leader/)).toBeVisible();
  await expect(crewCard(page, "Crew A").getByLabel("Leader")).toHaveCount(0);
  const allow = main(page).getByRole("switch", { name: "Let crew members without a login be crew leaders" });
  await page.goto("/settings");
  await main(page).getByText("Crew settings", { exact: true }).click();
  await expect(allow).not.toBeChecked();
  await allow.click();
  await expect(allow).toBeChecked();
  await page.goto("/crews");
  await crewCard(page, "Crew A").getByLabel("Leader").selectOption({ label: "Wes Worker" });
  await expect(onCrew.getByText("· Leader")).toBeVisible();

  // Edit: the new name shows on the crew too.
  await wes.getByRole("button", { name: "Edit" }).click();
  await main(page).getByRole("form", { name: "Edit Wes Worker" }).getByLabel("Name").fill("Wesley Worker");
  await main(page).getByRole("button", { name: "Save", exact: true }).click();
  await expect(onCrew.getByText("Wesley Worker")).toBeVisible();

  await createContact(page, "Dee", "Evans", "1 Main St");
  await createJobFromContact(page, "5000");
  await main(page).getByRole("combobox", { name: "Assign a crew" }).selectOption({ label: "Crew A" });
  await main(page).getByRole("button", { name: "Add crew" }).click();
  await expect(main(page).getByRole("list", { name: "Crews on this job" }).getByText("Wesley Worker (leader)")).toBeVisible();

  // Switching it off says who stops leading, and does nothing if cancelled. They stay on the crew.
  await page.goto("/settings");
  await main(page).getByText("Crew settings", { exact: true }).click();
  page.once("dialog", (d) => d.dismiss());
  await allow.click();
  await expect(allow).toBeChecked();
  page.once("dialog", (d) => {
    expect(d.message()).toContain("Wesley Worker (Crew A)");
    void d.accept();
  });
  await allow.click();
  await expect(allow).not.toBeChecked();
  await page.goto("/crews");
  await expect(onCrew.getByText("Wesley Worker")).toBeVisible();
  await expect(onCrew.getByText("· Leader")).toHaveCount(0);

  await page.goto("/crews");
  page.once("dialog", (d) => d.accept());
  await main(page).getByRole("listitem", { name: "Wesley Worker" }).getByRole("button", { name: "Delete" }).click();
  await expect(main(page).getByText("Nobody on this crew yet.")).toBeVisible();
  await expect(main(page).getByText("Wesley Worker")).toHaveCount(0);
});

test("a person without a login can't reuse a teammate's phone or email", async ({ page }) => {
  const { email } = await signUpWithCompany(page, "Duplicates Co");
  await page.goto("/team");
  await main(page).getByRole("button", { name: /phone for Pat Roofer/ }).click();
  await field(page, "Mobile phone").fill("(555) 222-3333");
  await main(page).getByRole("button", { name: "Save phone" }).click();
  await expect(main(page).getByRole("link", { name: "(555) 222-3333" })).toBeVisible();

  await page.goto("/crews");
  const add = main(page).getByRole("form", { name: "Add a person" });
  const save = add.getByRole("button", { name: "Add person" });
  await add.getByLabel("Name").fill("Wes Worker");
  await add.getByLabel("Mobile phone").fill("+1 555.222.3333");
  await save.click();
  await expect(add.getByText("This phone number belongs to Pat Roofer, who is already on your team.")).toBeVisible();

  await add.getByLabel("Mobile phone").fill("5552224444");
  await add.getByLabel("Email").fill(email.toUpperCase());
  await save.click();
  await expect(add.getByText("This email belongs to Pat Roofer, who is already on your team.")).toBeVisible();

  await add.getByLabel("Email").fill("");
  await save.click();
  const wes = main(page).getByRole("list", { name: "People without a login" }).getByRole("listitem", { name: "Wes Worker" });
  await expect(wes.getByText("(555) 222-4444")).toBeVisible();

  // Editing can't bring in a teammate's details either.
  await wes.getByRole("button", { name: "Edit" }).click();
  const edit = main(page).getByRole("form", { name: "Edit Wes Worker" });
  await edit.getByLabel("Mobile phone").fill("5552223333");
  await edit.getByRole("button", { name: "Save", exact: true }).click();
  await expect(edit.getByText(/This phone number belongs to Pat Roofer/)).toBeVisible();
});

test("crew see jobs' estimated value only when an owner turns it on in User permissions", async ({ page, browser }) => {
  const { email: ownerEmail } = await signUpWithCompany(page, "Value Co");
  const cam = await addCrewMember(ownerEmail, "Cam Crew");
  await createContact(page, "Val", "Ue", "9 Price St");
  await createJobFromContact(page, "7500");
  const jobUrl = page.url();
  await expect(main(page).getByText("$7,500")).toBeVisible();
  await page.goto("/crews");
  await addCrew(page, "Crew V");
  await expect(crewCard(page, "Crew V")).toBeVisible();
  await addToCrew(page, "Crew V", "Cam Crew");
  await page.goto(jobUrl);
  await main(page).getByRole("combobox", { name: "Assign a crew" }).selectOption({ label: "Crew V" });
  await main(page).getByRole("button", { name: "Add crew" }).click();
  await expect(main(page).getByRole("list", { name: "Crews on this job" }).getByText("Crew V")).toBeVisible();

  // Off to start: no value for the crew on the job, the board or the list.
  const crew = await logIn(browser, cam.email);
  for (const view of ["/jobs", "/jobs?view=list"]) {
    await crew.page.goto(view);
    await expect(main(crew.page).getByText("Replacement – 9 Price St")).toBeVisible();
    await expect(main(crew.page).getByText("$7,500")).toHaveCount(0);
  }
  await crew.page.goto(jobUrl);
  await expect(main(crew.page).getByText("Val Ue")).toBeVisible();
  await expect(main(crew.page).getByText("Estimated value")).toHaveCount(0);
  await expect(main(crew.page).getByText("$7,500")).toHaveCount(0);

  // The owner turns it on under Crew in User permissions; it's gone from Crew settings.
  await page.goto("/settings");
  await main(page).getByText("User permissions", { exact: true }).click();
  const see = main(page).getByRole("switch", { name: "Crew: See jobs' estimated value" });
  await expect(see).not.toBeChecked();
  await see.click();
  await expect(see).toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.screen.width)).toBe(true);
  await expect(main(page).getByRole("switch", { name: /Hide jobs' estimated value/ })).toHaveCount(0);

  await crew.page.reload();
  await expect(main(crew.page).getByText("Estimated value")).toBeVisible();
  await expect(main(crew.page).getByText("$7,500")).toBeVisible();
  await crew.ctx.close();
});
