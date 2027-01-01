import { writeFile } from "node:fs/promises";

import { expect, test, type Page } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";

import { createContact, createJobFromContact, field, signUpWithCompany } from "./helpers";

const main = (page: Page) => page.getByRole("main");
const needed = (page: Page) => main(page).getByRole("list", { name: "Still needed before a contract" });
const fitsPhone = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.screen.width);
const CONTRACT_ITEM = "Set up a customer contract for retail jobs in Sales settings";

/** A one-page stand-in for a customer contract, with labels the app knows. */
async function contractPdf(path: string) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([612, 792]);
  const line = (text: string, x: number, y: number) => page.drawText(text, { x, y, size: 10, font });
  line("Sample Roofing Contract", 72, 740);
  line("Owner Name:", 40, 700);
  line("Owner Phone:", 40, 680);
  line("Owner Email:", 300, 680);
  line("UPGRADES", 40, 640);
  line("$", 380, 640);
  line("Owner Signature:", 40, 560);
  line("Date:", 360, 560);
  await writeFile(path, await doc.save());
}

async function openSales(page: Page) {
  await page.goto("/settings");
  await main(page).getByText("Sales settings", { exact: true }).click();
}

test("owner uploads a customer contract, the app suggests its boxes, and jobs of its kind get it", async ({ page }, info) => {
  test.slow(); // PDFs
  page.on("dialog", (d) => void d.accept());
  await signUpWithCompany(page, "Template Roofing");

  // A retail job: no contract set up yet.
  await createContact(page, "Tia", "Owner", "9 Elm St");
  await createJobFromContact(page, "9000");
  const jobUrl = page.url();
  const section = main(page).getByRole("region", { name: "Contract details" });
  await expect(needed(page).getByText(CONTRACT_ITEM)).toBeVisible();

  // Upload the PDF; the editor opens.
  await openSales(page);
  const contracts = main(page).getByRole("region", { name: "Customer contracts" });
  await expect(contracts.getByText("No customer contracts yet.")).toBeVisible();
  const pdf = info.outputPath("Roofing_Contract.pdf");
  await contractPdf(pdf);
  await contracts.getByLabel("Contract PDF").setInputFiles(pdf);
  await expect(page).toHaveURL(/\/settings\/contracts\//);
  await expect(page.getByRole("heading", { name: "Roofing Contract" })).toBeVisible();
  await expect(main(page).locator('[aria-busy="false"]')).toHaveCount(1); // the PDF finished drawing
  await expect(main(page).getByRole("list", { name: "Needed before sending" }).getByText("A box for Owner 1's signature")).toBeVisible();

  // Suggest boxes reads the labels.
  await page.getByRole("button", { name: "Suggest boxes" }).click();
  await expect(main(page).getByText("Added 6 boxes. Check each one, then preview and save.")).toBeVisible();
  for (const label of ["Owner 1: name", "Owner 1: phone", "Owner 1: email", "Upgrades", "Owner 1: signature", "Owner 1: date signed"]) {
    await expect(main(page).getByRole("button", { name: `${label} box`, exact: true })).toHaveCount(1);
  }
  // Nothing new the second time.
  await page.getByRole("button", { name: "Suggest boxes" }).click();
  await expect(main(page).getByText("No more boxes to suggest. Add any others by hand.")).toBeVisible();
  expect(await fitsPhone(page)).toBe(true);

  // A box switched to Owner 2, and one added by hand.
  await main(page).getByRole("button", { name: "Owner 1: email box", exact: true }).click();
  await field(page, "Whose").selectOption("Owner 2");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(main(page).getByRole("button", { name: "Owner 2: email box", exact: true })).toHaveCount(1);
  await field(page, "Add a box").selectOption({ label: "Claim #" });
  const sheet = main(page).getByRole("group", { name: "Page 1 of 1" });
  const size = (await sheet.boundingBox())!;
  await sheet.click({ position: { x: size.width * 0.6, y: size.height * 0.2 } });
  await page.getByRole("button", { name: "Done" }).click();

  // The sample fills in made-up job details.
  await page.getByRole("button", { name: "Preview" }).click();
  const sample = main(page).getByRole("region", { name: "Sample preview" });
  await expect(sample.getByText(/made-up owners/)).toBeVisible();
  await expect(sample.locator('[aria-busy="false"]')).toHaveCount(1);
  await sample.getByRole("button", { name: "Back to boxes" }).first().click();

  await page.getByRole("button", { name: "Save boxes" }).click();
  await expect(main(page).getByText("Boxes saved.")).toBeVisible();

  // It's used for all jobs, so the retail job has it.
  await page.goto(jobUrl);
  await expect(section.getByText("Roofing Contract", { exact: true })).toBeVisible();
  await expect(needed(page).getByText(CONTRACT_ITEM)).toHaveCount(0);

  // Only for insurance jobs: the retail job loses it.
  await openSales(page);
  const card = contracts.getByRole("listitem", { name: "Roofing Contract" });
  await expect(card.getByText("7 boxes.")).toBeVisible();
  await card.getByLabel("Name").fill("Insurance Contract");
  await card.getByLabel("Used for").selectOption({ label: "Insurance jobs" });
  await card.getByRole("button", { name: "Save" }).click();
  await expect(contracts.getByText("Saved.")).toBeVisible();
  expect(await fitsPhone(page)).toBe(true);
  await page.goto(jobUrl);
  await expect(section.getByText("None set up for this kind of job")).toBeVisible();
  await expect(needed(page).getByText(CONTRACT_ITEM)).toBeVisible();

  // Removing a contract nobody used deletes it.
  await openSales(page);
  await contracts.getByRole("listitem", { name: "Insurance Contract" }).getByRole("button", { name: "Remove" }).click();
  await expect(contracts.getByText("No customer contracts yet.")).toBeVisible();
});
