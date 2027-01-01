import { expect, test, type Page } from "@playwright/test";

import { addCrewMember } from "./admin";
import { PASSWORD, createContact, createJobFromContact, field, signUpWithCompany } from "./helpers";

const main = (page: Page) => page.getByRole("main");
const stageButton = (page: Page, name: string) => main(page).getByRole("group", { name: "Stage" }).getByRole("button", { name, exact: true });

test("create an insurance job, move stages, add notes, mark lost, find it in board and list", async ({ page }) => {
  await signUpWithCompany(page);
  await createContact(page, "Alice", "Smith", "12 Oak St");

  // New job from the contact page; the only address is preselected
  await main(page).getByRole("link", { name: "New job" }).click();
  await expect(page.getByRole("heading", { name: "New job" })).toBeVisible();
  await expect(main(page).getByText(/^Customer:\s*Alice Smith$/).filter({ visible: true })).toBeVisible();
  await expect(field(page, "Address")).toHaveValue(/.+/);
  await page.getByRole("radio", { name: "Insurance" }).click();
  await field(page, "Estimated value ($)").fill("14,500");
  await field(page, "Insurance carrier").fill("State Farm");
  await field(page, "Claim number").fill("CLM-123");
  await field(page, "Policy number").fill("POL-456");
  await field(page, "Adjuster name").fill("Dana Adjuster");
  await field(page, "Deductible ($)").fill("1000");
  await field(page, "Date of loss").fill("2026-06-01");
  await page.getByRole("button", { name: "Create job" }).click();

  // Job page
  await expect(page.getByRole("heading", { name: "Replacement – 12 Oak St" })).toBeVisible();
  await expect(stageButton(page, "Lead")).toHaveAttribute("aria-pressed", "true");
  const details = main(page).getByRole("region", { name: "Details" });
  await expect(details.getByText("$14,500")).toBeVisible();
  await expect(details.getByText("Insurance", { exact: true })).toBeVisible();
  const claim = main(page).getByRole("region", { name: "Insurance claim" });
  await expect(claim.getByText("State Farm")).toBeVisible();
  await expect(claim.getByText("CLM-123")).toBeVisible();
  // The policy number sits directly under the claim number.
  const claimBox = (await claim.getByText("CLM-123").boundingBox())!;
  const policyBox = (await claim.getByText("POL-456").boundingBox())!;
  expect(Math.abs(policyBox.x - claimBox.x)).toBeLessThan(2);
  expect(policyBox.y).toBeGreaterThan(claimBox.y);
  // It survives an edit that doesn't touch it.
  const jobUrl = page.url();
  await page.goto(`${jobUrl}/edit`);
  await expect(field(page, "Policy number")).toHaveValue("POL-456");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page).toHaveURL(jobUrl);
  await expect(claim.getByText("POL-456")).toBeVisible();
  await expect(claim.getByText("$1,000")).toBeVisible();
  await expect(main(page).getByRole("link", { name: /Call/ })).toHaveAttribute("href", "tel:5551234567");

  // Move stage → logged on the timeline
  await stageButton(page, "Signed").click();
  await expect(stageButton(page, "Signed")).toHaveAttribute("aria-pressed", "true");
  const timeline = main(page).getByRole("list", { name: "Timeline" });
  await expect(timeline.getByText("Moved from Lead to Signed")).toBeVisible();

  // Notes
  await page.getByRole("button", { name: "Add note" }).click();
  await expect(main(page).getByText("Write a note first")).toBeVisible();
  await field(page, "Add a note").fill("Homeowner wants charcoal shingles.");
  await page.getByRole("button", { name: "Add note" }).click();
  await expect(timeline.getByText("Homeowner wants charcoal shingles.")).toBeVisible();
  await expect(field(page, "Add a note")).toHaveValue("");

  // Lost needs a reason
  await stageButton(page, "Lost").click();
  await expect(page.getByRole("button", { name: "Mark lost" })).toBeDisabled();
  await field(page, "Why was this job lost?").fill("Went with another roofer");
  await page.getByRole("button", { name: "Mark lost" }).click();
  await expect(main(page).getByText("Lost because: Went with another roofer")).toBeVisible();
  await expect(timeline.getByText("Moved from Signed to Lost")).toBeVisible();

  // Board: in the Lost column
  await page.goto("/jobs");
  await expect(main(page).getByRole("region", { name: "Lost column" }).getByText("Replacement – 12 Oak St")).toBeVisible();

  // List + filters
  await main(page).getByRole("link", { name: "List" }).click();
  await expect(page).toHaveURL(/view=list/);
  const list = main(page).getByRole("list", { name: "Jobs" });
  await expect(list.getByText("Replacement – 12 Oak St")).toBeVisible();
  await main(page).getByRole("combobox", { name: "Job type" }).selectOption("gutters");
  await expect(page).toHaveURL(/type=gutters/);
  await expect(main(page).getByText("No jobs match these filters.")).toBeVisible();
  await main(page).getByRole("combobox", { name: "Job type" }).selectOption("");
  await main(page).getByRole("combobox", { name: "Retail or insurance" }).selectOption("insurance");
  await expect(page).toHaveURL(/kind=insurance/);
  await expect(list.getByText("Replacement – 12 Oak St")).toBeVisible();
  await main(page).getByRole("searchbox", { name: "Search jobs" }).fill("alice");
  await main(page).getByRole("searchbox", { name: "Search jobs" }).press("Enter");
  await expect(page).toHaveURL(/q=alice/);
  await expect(list.getByText("Replacement – 12 Oak St")).toBeVisible();

  // Contact page lists the job
  await list.getByRole("link").first().click();
  await expect(page.getByRole("heading", { name: "Replacement – 12 Oak St" })).toBeVisible();
  await main(page).getByRole("link", { name: "Alice Smith", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Alice Smith" })).toBeVisible();
  await expect(main(page).getByRole("region", { name: "Jobs" }).getByText("Replacement – 12 Oak St")).toBeVisible();
});

test("edit and delete a job", async ({ page }) => {
  await signUpWithCompany(page);
  await createContact(page, "Bob", "Jones", "4 Elm Ave");
  await createJobFromContact(page, "9000");
  await main(page).getByRole("link", { name: "Edit", exact: true }).click();
  await field(page, "Title (optional)").fill("Bob's gutters");
  await field(page, "Job type").selectOption("gutters");
  await field(page, "Estimated value ($)").fill("abc");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(main(page).getByText(/Enter an amount like/)).toBeVisible();
  await field(page, "Estimated value ($)").fill("2500.50");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: "Bob's gutters" })).toBeVisible();
  const details = main(page).getByRole("region", { name: "Details" });
  await expect(details.getByText("$2,500.50")).toBeVisible();
  await expect(details.getByText("Gutters", { exact: true })).toBeVisible();

  await main(page).getByRole("link", { name: "Edit", exact: true }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete job" }).click();
  await expect(page).toHaveURL(/\/jobs$/);
  await expect(main(page).getByText("Bob's gutters").filter({ visible: true })).toHaveCount(0);
});

test("drag a card to another column on desktop", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Drag-and-drop is the desktop interaction");
  await signUpWithCompany(page);
  await createContact(page, "Cara", "Diaz", "7 Pine Rd");
  await createJobFromContact(page, "12000");
  await page.goto("/jobs");
  const card = main(page).getByRole("link", { name: /Replacement – 7 Pine Rd/ });
  const scheduled = main(page).getByRole("region", { name: "Scheduled column" });
  await expect(main(page).getByRole("region", { name: "Lead column" }).getByText("$12,000").first()).toBeVisible();
  // The board moves the card before the server has saved it, so wait for the save before reloading.
  const saved = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/jobs") && r.ok());
  await card.dragTo(scheduled);
  await expect(scheduled.getByText("Replacement – 7 Pine Rd")).toBeVisible();
  await (await saved).finished();
  await page.reload();
  await expect(main(page).getByRole("region", { name: "Scheduled column" }).getByText("Replacement – 7 Pine Rd")).toBeVisible();
  await expect(main(page).getByRole("region", { name: "Scheduled column" }).getByText("$12,000").first()).toBeVisible();
});

test("crew only see and update jobs assigned to them", async ({ page, browser }) => {
  const { email: ownerEmail } = await signUpWithCompany(page, "Crew Co");
  await createContact(page, "Dee", "Evans", "1 Main St");
  await createJobFromContact(page, "5000");
  const assignedUrl = page.url();
  await page.goto("/contacts");
  await createContact(page, "Finn", "Gray", "2 Side St");
  await createJobFromContact(page, "6000");
  const otherUrl = page.url();

  const crew = await addCrewMember(ownerEmail, "Riley Crew");

  // Owner assigns the crew member to the first job
  await page.goto(assignedUrl);
  await main(page).getByRole("combobox", { name: "Assign someone" }).selectOption({ label: "Riley Crew (Crew)" });
  await page.getByRole("button", { name: "Assign" }).click();
  await expect(main(page).getByRole("list", { name: "Assigned" }).getByText("Riley Crew")).toBeVisible();

  // Crew logs in
  const ctx = await browser.newContext();
  const crewPage = await ctx.newPage();
  await crewPage.goto("/login");
  await field(crewPage, "Email").fill(crew.email);
  await field(crewPage, "Password").fill(PASSWORD);
  await crewPage.getByRole("button", { name: "Log in" }).click();
  await expect(crewPage).toHaveURL(/\/jobs$/);

  // Sees only the assigned job, no "New" buttons
  await expect(main(crewPage).getByText("Replacement – 1 Main St")).toBeVisible();
  await expect(main(crewPage).getByText("Replacement – 2 Side St")).toHaveCount(0);
  await expect(main(crewPage).getByRole("link", { name: /New job/ })).toHaveCount(0);

  // Job page: can change stage and add notes; can't edit, mark lost or reassign
  await crewPage.goto(assignedUrl);
  await expect(main(crewPage).getByRole("link", { name: "Edit", exact: true })).toHaveCount(0);
  await expect(stageButton(crewPage, "Lost")).toHaveCount(0);
  await expect(main(crewPage).getByRole("combobox", { name: "Assign someone" })).toHaveCount(0);
  await stageButton(crewPage, "Scheduled").click();
  await expect(stageButton(crewPage, "Scheduled")).toHaveAttribute("aria-pressed", "true");
  await field(crewPage, "Add a note").fill("On site 7am.");
  await crewPage.getByRole("button", { name: "Add note" }).click();
  const timeline = main(crewPage).getByRole("list", { name: "Timeline" });
  await expect(timeline.getByText("On site 7am.")).toBeVisible();
  await expect(timeline.getByText("Riley Crew").first()).toBeVisible();

  // Unassigned job and staff-only pages are off limits
  await crewPage.goto(otherUrl);
  await expect(crewPage.getByRole("heading", { name: "Not found" })).toBeVisible();
  await crewPage.goto(`${assignedUrl}/edit`);
  await expect(crewPage).toHaveURL(assignedUrl);
  await crewPage.goto("/jobs/new");
  await expect(crewPage).toHaveURL(/\/jobs$/);
  await ctx.close();
});

test("another company can't see or open your jobs", async ({ page, browser }) => {
  await signUpWithCompany(page, "Private Roofing");
  await createContact(page, "Ivy", "Lane", "5 Secret St");
  await createJobFromContact(page, "7777");
  const jobUrl = page.url();

  const ctx = await browser.newContext();
  const other = await ctx.newPage();
  await signUpWithCompany(other, "Nosy Roofing");
  await expect(main(other).getByText("Replacement – 5 Secret St")).toHaveCount(0);
  await other.goto("/jobs?view=list&q=secret");
  await expect(main(other).getByText("No jobs match these filters.")).toBeVisible();
  for (const url of [jobUrl, `${jobUrl}/edit`]) {
    await other.goto(url);
    await expect(other.getByRole("heading", { name: "Not found" })).toBeVisible();
  }
  await ctx.close();
});
