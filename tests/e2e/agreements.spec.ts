import { writeFile } from "node:fs/promises";

import { expect, test, type Browser, type Page } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";

import { PASSWORD, field, signUpWithCompany, uniqueEmail } from "./helpers";

const main = (page: Page) => page.getByRole("main");
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.screen.width);

async function addTier(page: Page, name: string, rate: string) {
  await page.getByRole("button", { name: "Add a tier" }).click();
  await field(page, "Tier name").fill(name);
  await field(page, "Commission rate (%)").fill(rate);
  await page.getByRole("button", { name: "Save tier" }).click();
  await expect(main(page).getByRole("button", { name: `Edit ${name}` })).toBeVisible();
}

async function openSales(page: Page) {
  await page.goto("/settings");
  await main(page).getByText("Sales settings", { exact: true }).click();
}

async function inviteAndJoin(browser: Browser, page: Page, person: string, company: string, tier?: string) {
  await page.goto("/team");
  await field(page, "Their email").fill(uniqueEmail("sales"));
  await field(page, "Role").selectOption("sales");
  if (tier) await field(page, "Sales tier").selectOption({ label: tier });
  await page.getByRole("button", { name: "Create invite link" }).click();
  const link = page.getByRole("region", { name: "Invite someone" }).getByLabel("Invite link");
  await expect(link).toHaveValue(/\/invite\//);
  const ctx = await browser.newContext();
  const joiner = await ctx.newPage();
  await joiner.goto(await link.inputValue());
  await joiner.getByRole("link", { name: "Create account" }).click();
  await field(joiner, "Your name").fill(person);
  await field(joiner, "Password").fill(PASSWORD);
  await field(joiner, "Confirm password").fill(PASSWORD);
  await joiner.getByRole("button", { name: "Create account" }).click();
  await joiner.getByRole("button", { name: `Join ${company}` }).click();
  await expect(joiner).toHaveURL(/\/jobs$/);
  return joiner;
}

/** A one-page stand-in for the company's agreement. */
async function samplePdf(path: string) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  page.drawText("Sample Independent Contractor Agreement", { x: 72, y: 700, size: 16, font: await doc.embedFont(StandardFonts.Helvetica) });
  await writeFile(path, await doc.save());
}

/** Picks a box from the list, taps the page where it goes, and closes its panel. */
async function placeBox(page: Page, choice: string, label: string, x: number, y: number) {
  await field(page, "Add a box").selectOption({ label: choice });
  const sheet = main(page).getByRole("group", { name: "Page 1 of 1" });
  const size = await sheet.boundingBox();
  await sheet.click({ position: { x: size!.width * x, y: size!.height * y } });
  await expect(main(page).getByRole("button", { name: `${label} box` })).toHaveCount(1);
  await page.getByRole("button", { name: "Done" }).click();
}

async function draw(page: Page) {
  const pad = main(page).getByRole("img", { name: /Signature box/ });
  await pad.scrollIntoViewIfNeeded();
  const b = (await pad.boundingBox())!;
  await page.mouse.move(b.x + b.width * 0.2, b.y + b.height * 0.6);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.4, b.y + b.height * 0.3, { steps: 5 });
  await page.mouse.move(b.x + b.width * 0.7, b.y + b.height * 0.7, { steps: 5 });
  await page.mouse.up();
}

test("a rep and an owner sign an Independent Contractor Agreement, and the tier changes after", async ({ page, browser }, info) => {
  test.slow(); // two people and PDFs
  page.on("dialog", (d) => void d.accept());
  await signUpWithCompany(page, "Agree Roofing");
  await openSales(page);
  await addTier(page, "Tier 1", "10");
  await addTier(page, "Tier 2", "12.5");
  // Sam was a rep before the company had a template, so their tier applies right away.
  const sam = await inviteAndJoin(browser, page, "Sam Sales", "Agree Roofing", "Tier 1 (10%)");

  // The owner uploads the agreement and places the boxes.
  await openSales(page);
  const pdf = info.outputPath("agreement.pdf");
  await samplePdf(pdf);
  await main(page).locator('input[type="file"][accept*="pdf"]').setInputFiles(pdf);
  await expect(page).toHaveURL(/\/settings\/agreements\//);
  await expect(main(page).locator('[aria-busy="false"]')).toHaveCount(1); // the PDF finished drawing
  await placeBox(page, "Sales rep: signature", "Sales rep: signature", 0.1, 0.8);
  await placeBox(page, "Owner: signature", "Owner: signature", 0.55, 0.8);
  await placeBox(page, "Commission rate (number only, like 12.5)", "Commission rate", 0.3, 0.3);
  // A sample before saving: the editor steps aside, then comes back with the boxes still unsaved.
  page.on("console", (m) => m.type() === "error" && console.log("BROWSER:", m.text()));
  await page.getByRole("button", { name: "Preview" }).click();
  const sample = main(page).getByRole("region", { name: "Sample preview" });
  await expect(sample.getByText(/Sample Contractor and Sample Owner/)).toBeVisible();
  await expect(sample.getByText(/aren't saved yet/)).toBeVisible();
  await expect(sample.locator('[aria-busy="false"]')).toHaveCount(1); // the sample PDF finished drawing
  await expect(sample.getByRole("alert")).toHaveCount(0);
  expect(await fits(page)).toBe(true);
  await page.screenshot({ path: info.outputPath("preview.png"), fullPage: true });
  await sample.getByRole("button", { name: "Back to boxes" }).first().click();
  await expect(main(page).getByRole("button", { name: "Commission rate box" })).toBeVisible();
  await page.getByRole("button", { name: "Save boxes" }).click();
  await expect(main(page).getByText("Boxes saved.")).toBeVisible();
  expect(await fits(page)).toBe(true);
  await page.screenshot({ path: info.outputPath("boxes.png"), fullPage: true });
  await openSales(page);
  await expect(main(page).getByText("Ready to send.")).toBeVisible();

  // Moving Sam to Tier 2 sends the agreement; Tier 1 stays until both sign.
  await page.goto("/team");
  await field(page, "Sales tier for Sam Sales").selectOption({ label: "Tier 2 (12.5%)" });
  await page.getByRole("button", { name: "Send agreement" }).click();
  await expect(main(page).getByText(/sent to Sam Sales/)).toBeVisible();
  await page.reload();
  await expect(main(page).getByText("Waiting for Sam Sales to sign (Tier 2)")).toBeVisible();
  await expect(field(page, "Sales tier for Sam Sales").locator("option:checked")).toHaveText("Tier 1 (10%)");
  expect(await fits(page)).toBe(true);

  // Sam signs on their phone.
  await sam.goto("/more");
  await sam.getByRole("link", { name: /Please sign your Independent Contractor Agreement/ }).click();
  await expect(sam).toHaveURL(/\/agreements\//);
  await expect(main(sam).getByText("Tier: Tier 2 (12.5%)")).toBeVisible();
  await expect(main(sam).locator('[aria-busy="false"]')).toHaveCount(1);
  await sam.getByRole("button", { name: "Sign", exact: true }).click();
  await expect(main(sam).getByText("Sign in the box first.")).toBeVisible();
  await draw(sam);
  await sam.getByRole("checkbox").check();
  expect(await fits(sam)).toBe(true);
  await sam.screenshot({ path: info.outputPath("rep-signing.png"), fullPage: true });
  await sam.getByRole("button", { name: "Sign", exact: true }).click();
  await expect(main(sam).getByText(/An owner will sign next/)).toBeVisible();
  await sam.reload();
  await expect(sam.getByRole("link", { name: /Please sign your/ })).toHaveCount(0);

  // The owner is told, and signs.
  await page.goto("/notices");
  await main(page).getByRole("button", { name: /Agreement for an owner to sign.*Sam Sales/ }).click();
  await expect(page).toHaveURL(/\/agreements\//);
  await field(page, "Your printed name").fill("Olive Owner");
  await field(page, "Your title").fill("CEO");
  await draw(page);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Sign", exact: true }).click();
  // The page refreshes to the finished agreement.
  await expect(main(page).getByRole("link", { name: "Open the signed PDF" })).toBeVisible();
  await page.reload();
  await expect(main(page).getByText("Signed", { exact: true })).toBeVisible();
  const href = await main(page).getByRole("link", { name: "Open the signed PDF" }).getAttribute("href");
  const file = await page.request.get(href!);
  expect(file.headers()["content-type"]).toBe("application/pdf");
  const signed = await PDFDocument.load(await file.body());
  expect(signed.getPageCount()).toBe(2); // the agreement and the signing record

  // Now Tier 2 is in force, and Sam can open the signed copy too.
  await sam.goto("/more");
  await expect(main(sam).getByText("Tier 2 (12.5%)")).toBeVisible();
  await expect(main(sam).getByText(/: signed/)).toBeVisible();
  expect((await sam.request.get(href!)).status()).toBe(200);
  await page.goto("/team");
  await expect(main(page).getByText(/Agreement: Signed, effective/)).toBeVisible();
  await sam.context().close();
});

test("an owner attaches a copy a rep signed on paper", async ({ page, browser }, info) => {
  test.slow();
  await signUpWithCompany(page, "Paper Roofing");
  await openSales(page);
  await addTier(page, "Tier 1", "10");
  const rita = await inviteAndJoin(browser, page, "Rita Rep", "Paper Roofing", "Tier 1 (10%)");
  await page.goto("/team");
  const panel = main(page).getByRole("region", { name: "Agreement for Rita Rep" });
  await expect(panel.getByText("No agreement on file")).toBeVisible();
  await panel.getByRole("button", { name: "Attach signed copy" }).click();
  const pdf = info.outputPath("paper.pdf");
  await samplePdf(pdf);
  await panel.locator('input[type="file"]').setInputFiles(pdf);
  await expect(panel.getByText("Rita Rep is marked signed. The copy is saved.")).toBeVisible();
  await page.reload();
  await expect(panel.getByText(/Signed, effective/)).toBeVisible();
  expect(await fits(page)).toBe(true);
  await rita.goto("/more");
  await expect(main(rita).getByText(/: signed/)).toBeVisible();
  await rita.context().close();
});
