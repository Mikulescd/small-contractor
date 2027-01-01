import { expect, test, type Page } from "@playwright/test";

import { addCrewMember } from "./admin";
import { createContact, createJobFromContact, field, PASSWORD, signUpWithCompany } from "./helpers";

const main = (page: Page) => page.getByRole("main");
const needed = (page: Page) => main(page).getByRole("list", { name: "Still needed before a contract" });
const fitsPhone = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.screen.width);

async function openMenu(page: Page, title: string) {
  await page.goto("/settings");
  await main(page).getByText(title, { exact: true }).click();
}

test("owner sets up the scope list, fills in a job's contract details and clears the ready check", async ({ page, browser }) => {
  test.setTimeout(150_000);
  const { email } = await signUpWithCompany(page, "Contract Roofing");

  // Sales settings: start from the standard list, then change it.
  await openMenu(page, "Sales settings");
  const roofing = main(page).getByRole("list", { name: "Roofing", exact: true });
  await main(page).getByRole("button", { name: "Add the standard roofing list" }).click();
  await expect(roofing.getByText("Tear off", { exact: true })).toBeVisible();
  await expect(roofing.getByText("Shingle, Tile, Metal, Other · Brand")).toBeVisible();
  expect(await fitsPhone(page)).toBe(true);

  await main(page).getByRole("button", { name: "Add to Roofing" }).click();
  await field(page, "Name").fill("Ice shield");
  await field(page, "Choices to pick from, separated by commas (optional)").fill("Eaves, Valleys, eaves");
  await page.getByRole("button", { name: "Add item" }).click();
  await expect(main(page).getByText("Each choice can only be listed once")).toBeVisible();
  await field(page, "Choices to pick from, separated by commas (optional)").fill("Eaves, Valleys");
  await page.getByRole("button", { name: "Add item" }).click();
  await expect(roofing.getByText("Ice shield", { exact: true })).toBeVisible();

  // Moving up changes the order.
  const names = () => roofing.locator("li p.font-medium").allTextContents();
  expect((await names()).at(-1)).toBe("Ice shield");
  await main(page).getByRole("button", { name: "Move Ice shield up" }).click();
  await expect.poll(async () => (await names()).at(-2)).toBe("Ice shield");

  page.once("dialog", (d) => d.accept());
  await main(page).getByRole("button", { name: "Remove Skylights" }).click();
  await expect(roofing.getByText("Skylights", { exact: true })).toHaveCount(0);

  // A job: the ready check lists what's missing.
  await createContact(page, "Hal", "Owner", "5 Oak St");
  await createJobFromContact(page, "12000");
  const jobUrl = page.url();
  const section = main(page).getByRole("region", { name: "Contract details" });
  await expect(needed(page).getByRole("link", { name: "Add the customer's email" })).toBeVisible();
  await expect(needed(page).getByRole("link", { name: "Choose the sales rep" })).toBeVisible();
  await expect(needed(page).getByRole("link", { name: "Pick the scope of work" })).toBeVisible();
  await expect(needed(page).getByRole("link", { name: "Add the license number in Settings" })).toBeVisible();
  await expect(section.getByText("None picked yet")).toBeVisible();

  // Make it an insurance job with a sales rep.
  await page.goto(`${jobUrl}/edit`);
  await main(page).getByRole("radio", { name: "Insurance" }).click();
  await field(page, "Sales rep").selectOption({ label: "Pat Roofer" });
  await field(page, "Insurance carrier").fill("Good Hands");
  await field(page, "Claim number").fill("CL-77");
  await field(page, "Deductible ($)").fill("1000");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(jobUrl);
  await expect(needed(page).getByRole("link", { name: "Choose when the deductible is paid" })).toBeVisible();
  await expect(needed(page).getByRole("link", { name: "Add the sales rep's phone" })).toBeVisible();

  // Contract details.
  await section.getByRole("link", { name: "Edit contract details" }).click();
  await expect(page.getByRole("heading", { name: "Contract details" })).toBeVisible();
  await field(page, "Email").fill("kim@example.com");
  await page.getByRole("button", { name: "Save contract details" }).click();
  await expect(main(page).getByText("Add the second owner's name")).toBeVisible();
  await field(page, "Name").fill("Kim Owner");

  await main(page).getByLabel("Tear off", { exact: true }).check();
  await field(page, "Tear off: Layers").fill("2");
  await main(page).getByLabel("Roofing material", { exact: true }).check();
  await main(page).getByRole("radio", { name: "Shingle" }).check();
  await field(page, "Roofing material: Brand").fill("Summit Shingles");
  await main(page).getByLabel("Protect landscape", { exact: true }).check();
  await field(page, "Notes and upgrades").fill("Class 4 upgrade");
  await field(page, "Exclusions").fill("Interior paint");
  await field(page, "Deductible is paid").selectOption({ label: "On signing" });
  await field(page, "Upgrades ($)").fill("250.50");
  await field(page, "Estimated start").fill("2027-03-10");
  await field(page, "Estimated completion").fill("2027-03-08");
  await page.getByRole("button", { name: "Save contract details" }).click();
  await expect(main(page).getByText("Completion can't be before the start")).toBeVisible();
  await field(page, "Estimated completion").fill("2027-03-12");
  expect(await fitsPhone(page)).toBe(true);
  await page.getByRole("button", { name: "Save contract details" }).click();
  await expect(page).toHaveURL(new RegExp(`${jobUrl}#contract-details$`));

  await expect(section.getByText("Kim Owner · kim@example.com")).toBeVisible();
  await expect(section.getByText("On signing")).toBeVisible();
  await expect(section.getByText("$250.50")).toBeVisible();
  await expect(section.getByText("$1,250.50")).toBeVisible();
  await expect(section.getByText(": 2 layers", { exact: false })).toHaveCount(0);
  await expect(section.getByText(": Layers: 2")).toBeVisible();
  await expect(section.getByText(": Shingle · Brand: Summit Shingles")).toBeVisible();
  await expect(section.getByText("Protect landscape", { exact: true })).toBeVisible();
  await expect(section.getByText("Class 4 upgrade")).toBeVisible();
  await expect(needed(page).getByRole("link", { name: "Pick the scope of work" })).toHaveCount(0);
  await expect(needed(page).getByRole("link", { name: "Choose when the deductible is paid" })).toHaveCount(0);

  // The saved answers come back in the form; unpicking an item removes it.
  await section.getByRole("link", { name: "Edit contract details" }).click();
  await expect(field(page, "Tear off: Layers")).toHaveValue("2");
  await expect(main(page).getByRole("radio", { name: "Shingle" })).toBeChecked();
  await main(page).getByLabel("Protect landscape", { exact: true }).uncheck();
  await page.getByRole("button", { name: "Save contract details" }).click();
  await expect(page).toHaveURL(new RegExp(`${jobUrl}#contract-details$`));
  await expect(section.getByText("Protect landscape", { exact: true })).toHaveCount(0);

  // A scope item on a job can't be deleted: removing it retires it.
  await openMenu(page, "Sales settings");
  page.once("dialog", (d) => d.accept());
  await main(page).getByRole("button", { name: "Remove Tear off" }).click();
  await expect(main(page).getByText("That item is on a job, so it was retired instead of deleted.")).toBeVisible();
  await expect(main(page).getByRole("list", { name: "Retired scope items" }).getByText("Tear off")).toBeVisible();
  await page.goto(jobUrl);
  await expect(section.getByText(": Layers: 2")).toBeVisible();

  // Company and rep details clear the rest.
  await openMenu(page, "Company profile");
  await field(page, "Company phone").fill("801 555 0100");
  await field(page, "Legal name").fill("Contract Roofing LLC");
  await field(page, "Company address").fill("1 Main St, Town UT 84000");
  await field(page, "License number").fill("12345-5501");
  await field(page, "Warranty web address").fill("example.com/warranty");
  await page.getByRole("button", { name: "Save company profile" }).click();
  await expect(main(page).getByText("Enter a web address starting with https://")).toBeVisible();
  await field(page, "Warranty web address").fill("https://example.com/warranty");
  await page.getByRole("button", { name: "Save company profile" }).click();
  await expect(main(page).getByText("Company profile saved.")).toBeVisible();
  // The app keeps the everyday name.
  await page.goto("/more");
  await expect(main(page).getByText("Contract Roofing", { exact: true })).toBeVisible();

  await page.goto("/team");
  await main(page).getByRole("button", { name: "Add phone for Pat Roofer" }).click();
  await field(page, "Mobile phone").fill("801 555 0101");
  await page.getByRole("button", { name: "Save phone" }).click();
  await main(page).getByRole("button", { name: "Add job title for Pat Roofer" }).click();
  await field(page, "Job title").fill("Sales Manager");
  await page.getByRole("button", { name: "Save title" }).click();
  await expect(main(page).getByText("Sales Manager")).toBeVisible();

  // Each missing item links to where it's fixed.
  await page.goto(jobUrl);
  await needed(page).getByRole("link", { name: "Add the customer's email" }).click();
  await field(page, "Email").fill("hal@example.com");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: "Hal Owner" })).toBeVisible();

  // Only a customer contract is left; contract-templates.spec covers setting one up.
  await page.goto(jobUrl);
  await expect(needed(page).getByRole("listitem")).toHaveText(["Set up a customer contract for insurance jobs in Sales settings"]);
  await expect(section.getByText("None set up for this kind of job")).toBeVisible();

  // Crew on the job see the scope and notes, but no money or edit button.
  const cam = await addCrewMember(email, "Cam Crew");
  await page.reload();
  await main(page).getByRole("combobox", { name: "Assign someone" }).selectOption({ label: "Cam Crew (Crew)" });
  await main(page).getByRole("button", { name: "Assign", exact: true }).click();
  await expect(main(page).getByRole("list", { name: "Assigned" }).getByText("Cam Crew")).toBeVisible();
  const ctx = await browser.newContext();
  const crew = await ctx.newPage();
  await crew.goto("/login");
  await field(crew, "Email").fill(cam.email);
  await field(crew, "Password").fill(PASSWORD);
  await crew.getByRole("button", { name: "Log in" }).click();
  await expect(crew).toHaveURL(/\/jobs$/);
  await crew.goto(jobUrl);
  const crewSection = main(crew).getByRole("region", { name: "Contract details" });
  await expect(crewSection.getByText(": Shingle · Brand: Summit Shingles")).toBeVisible();
  await expect(crewSection.getByText("Interior paint")).toBeVisible();
  await expect(crewSection.getByText("Upgrades", { exact: true })).toHaveCount(0);
  await expect(crewSection.getByText("$1,250.50")).toHaveCount(0);
  await expect(crewSection.getByRole("link", { name: "Edit contract details" })).toHaveCount(0);
  await expect(crewSection.getByText("Still needed before a contract")).toHaveCount(0);
  await ctx.close();
});
