import { expect, test, type Page } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";

import { createContact, createJobFromContact, field, signUpWithCompany } from "./helpers";

const main = (page: Page) => page.getByRole("main");
const fitsPhone = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.screen.width);

async function warrantyPdf(text: string) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.addPage([612, 792]).drawText(text, { x: 72, y: 700, size: 18, font });
  return { name: "warranty.pdf", mimeType: "application/pdf", buffer: Buffer.from(await doc.save()) };
}

test("an owner uploads the warranty and shares a public page with its own address", async ({ page, browser }) => {
  test.setTimeout(120_000);
  await signUpWithCompany(page, "Warranty Roofing");
  const slug = `w-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  await page.goto("/settings");
  await main(page).getByText("Company profile", { exact: true }).click();
  const section = main(page).getByRole("region", { name: "Warranty page" });
  // Starts from the company name, in lowercase with dashes.
  await expect(field(page, "Page address")).toHaveValue("warranty-roofing");
  await expect(section.getByText("No warranty uploaded yet.")).toBeVisible();

  const upload = section.locator('input[type="file"]');
  await upload.setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hi") });
  await expect(section.getByText("Upload the warranty as a PDF.")).toBeVisible();
  await upload.setInputFiles(await warrantyPdf("Workmanship warranty v1"));
  await expect(section.getByText("Warranty uploaded.")).toBeVisible();
  await expect(section.getByText("Save a page address to turn the page on.")).toBeVisible();

  await field(page, "Page address").fill("Bad Address");
  await expect(field(page, "Page address")).toHaveValue("bad address");
  await section.getByRole("button", { name: "Save page address" }).click();
  await expect(section.getByText(/Use 3 to 50 lowercase letters/)).toBeVisible();
  await field(page, "Page address").fill(slug);
  await section.getByRole("button", { name: "Save page address" }).click();
  await expect(section.getByText("Page address saved.")).toBeVisible();
  const pageUrl = new URL(`/warranty/${slug}`, page.url()).toString();
  await expect(section.getByText(pageUrl, { exact: true })).toBeVisible();
  await expect(section.getByRole("link", { name: "Open page" })).toHaveAttribute("href", pageUrl);
  expect(await fitsPhone(page)).toBe(true);

  // Anyone with the link sees it, signed in or not.
  const ctx = await browser.newContext();
  const visitor = await ctx.newPage();
  await visitor.goto(`/warranty/${slug.toUpperCase()}`);
  await expect(visitor.getByRole("heading", { name: "Warranty" })).toBeVisible();
  await expect(main(visitor).getByText("Warranty Roofing")).toBeVisible();
  await expect(main(visitor).locator('[aria-busy="false"]')).toBeVisible();
  await expect(main(visitor).locator("canvas")).toHaveCount(1);
  await expect(main(visitor).getByRole("alert")).toHaveCount(0);
  expect(await fitsPhone(visitor)).toBe(true);
  const download = main(visitor).getByRole("link", { name: "Download PDF" });
  const file = await visitor.request.get((await download.getAttribute("href"))!);
  expect(file.headers()["content-type"]).toBe("application/pdf");
  expect(file.headers()["content-disposition"]).toContain("attachment");
  expect((await PDFDocument.load(await file.body())).getPageCount()).toBe(1);

  await visitor.goto("/warranty/no-such-company-here");
  await expect(visitor.getByRole("heading", { name: "This warranty page doesn't exist" })).toBeVisible();
  await ctx.close();

  // Replacing the PDF keeps the address; the old one is kept.
  await upload.setInputFiles(await warrantyPdf("Workmanship warranty v2"));
  await expect(section.getByText("Warranty uploaded.")).toBeVisible();
  await expect(section.getByText("Earlier versions (1)")).toBeVisible();
  await expect(section.getByText(pageUrl, { exact: true })).toBeVisible();

  // With no typed warranty address, contracts use the page.
  await createContact(page, "Wen", "Tee", "8 Elm St");
  await createJobFromContact(page, "9000");
  const needed = main(page).getByRole("list", { name: "Still needed before a contract" });
  await expect(needed.getByText("Add the license number in Settings")).toBeVisible();
  await expect(needed.getByText("Add the warranty web address in Settings")).toHaveCount(0);
});
