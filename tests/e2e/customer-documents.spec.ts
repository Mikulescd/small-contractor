import { writeFile } from "node:fs/promises";

import { expect, test, type Page } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";

import { createContact, createJobFromContact, field, signUpWithCompany } from "./helpers";

const main = (page: Page) => page.getByRole("main");
const fitsPhone = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.screen.width);

/** A one-page contract with labels the app places boxes for, including initials. */
async function contractPdf(path: string) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([612, 792]);
  const line = (text: string, x: number, y: number) => page.drawText(text, { x, y, size: 10, font });
  line("Roofing Contract", 72, 740);
  line("Owner Name:", 40, 700);
  line("I have read the warranty terms", 40, 640);
  line("Initials.", 420, 640);
  line("Owner Signature:", 40, 560);
  line("Date:", 360, 560);
  line("By:", 40, 480);
  line("Rep Signature:", 40, 420);
  await writeFile(path, await doc.save());
}

async function draw(page: Page, name: RegExp) {
  const pad = main(page).getByRole("img", { name });
  await pad.scrollIntoViewIfNeeded();
  const b = (await pad.boundingBox())!;
  await page.mouse.move(b.x + b.width * 0.2, b.y + b.height * 0.6);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.4, b.y + b.height * 0.3, { steps: 5 });
  await page.mouse.move(b.x + b.width * 0.7, b.y + b.height * 0.7, { steps: 5 });
  await page.mouse.up();
}

async function sign(page: Page, initials: boolean) {
  await draw(page, /Signature box/);
  if (initials) await draw(page, /Initials box/);
  await main(page).getByRole("checkbox").check();
  await main(page).getByRole("button", { name: "Sign", exact: true }).click();
}

test("a customer signs a contract by link, then the rep and the company, and the customer gets a copy", async ({ page, browser }, info) => {
  test.setTimeout(240_000);
  page.on("dialog", (d) => void d.accept());
  await signUpWithCompany(page, "Docs Roofing");

  // Company details every contract needs.
  await page.goto("/settings");
  await main(page).getByText("Company profile", { exact: true }).click();
  await field(page, "Company phone").fill("801 555 0100");
  await field(page, "Company address").fill("1 Main St, Town UT 84000");
  await field(page, "License number").fill("12345-5501");
  await field(page, "Warranty web address").fill("https://example.com/warranty");
  await page.getByRole("button", { name: "Save company profile" }).click();
  await expect(main(page).getByText("Company profile saved.")).toBeVisible();
  await page.goto("/team");
  await main(page).getByRole("button", { name: "Add phone for Pat Roofer" }).click();
  await field(page, "Mobile phone").fill("801 555 0101");
  await page.getByRole("button", { name: "Save phone" }).click();
  await expect(main(page).getByText("(801) 555-0101")).toBeVisible();

  // Sales settings: the scope list, the contract with its boxes, and the cancel period.
  await page.goto("/settings");
  await main(page).getByText("Sales settings", { exact: true }).click();
  await main(page).getByRole("button", { name: "Add the standard roofing list" }).click();
  await expect(main(page).getByRole("list", { name: "Roofing", exact: true }).getByText("Tear off", { exact: true })).toBeVisible();
  const cancel = main(page).getByRole("region", { name: "Cancel period" });
  await expect(cancel.getByText("Independence Day").first()).toBeVisible();
  await expect(field(page, "Customers can cancel for")).toHaveValue("3");
  const pdf = info.outputPath("Roofing_Contract.pdf");
  await contractPdf(pdf);
  await main(page).getByRole("region", { name: "Customer contracts" }).getByLabel("Contract PDF").setInputFiles(pdf);
  await expect(page).toHaveURL(/\/settings\/contracts\//);
  await expect(main(page).locator('[aria-busy="false"]')).toHaveCount(1);
  await page.getByRole("button", { name: "Suggest boxes" }).click();
  await expect(main(page).getByText(/^Added \d+ boxes/)).toBeVisible();
  for (const label of ["Owner 1: signature", "Owner 1: initials", "Owner 1: date signed", "Sales rep: signature", "Company signer: signature"]) {
    await expect(main(page).getByRole("button", { name: `${label} box`, exact: true })).toHaveCount(1);
  }
  await page.getByRole("button", { name: "Save boxes" }).click();
  await expect(main(page).getByText("Boxes saved.")).toBeVisible();

  // A ready retail job.
  await createContact(page, "Hal", "Owner", "5 Oak St");
  await createJobFromContact(page, "12000");
  const jobUrl = page.url();
  await page.goto(`${jobUrl}/edit`);
  await field(page, "Sales rep").selectOption({ label: "Pat Roofer" });
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(jobUrl);
  await main(page).getByRole("list", { name: "Still needed before a contract" }).getByRole("link", { name: "Add the customer's email" }).click();
  await field(page, "Email").fill("hal@example.com");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: "Hal Owner" })).toBeVisible();
  await page.goto(`${jobUrl}/contract`);
  await main(page).getByLabel("Tear off", { exact: true }).check();
  await field(page, "Tear off: Layers").fill("1");
  await field(page, "Estimated start").fill("2027-03-10");
  await field(page, "Estimated completion").fill("2027-03-12");
  await page.getByRole("button", { name: "Save contract details" }).click();
  await expect(page).toHaveURL(new RegExp(`${jobUrl}#contract-details$`));
  const section = main(page).getByRole("region", { name: "Contract details" });
  await expect(section.getByRole("status").getByText("Ready for a contract")).toBeVisible();

  // Make the document.
  await section.getByRole("button", { name: "Create contract document" }).click();
  await expect(page).toHaveURL(/\/jobs\/[0-9a-f-]{36}\/documents\/[0-9a-f-]{36}$/);
  const docUrl = page.url();
  await expect(page.getByRole("heading", { name: "Roofing Contract" })).toBeVisible();
  const signers = main(page).getByRole("list", { name: "Signers" });
  await expect(signers.getByText("Owner 1: Hal Owner · their turn")).toBeVisible();
  await expect(main(page).locator('[aria-busy="false"]')).toHaveCount(1);
  expect(await fitsPhone(page)).toBe(true);

  // Owner 1 signs with a text link, without signing in.
  await main(page).getByRole("button", { name: "Text link to Owner 1" }).click();
  const message = await main(page).getByRole("region", { name: "Signing link for Owner 1" }).getByLabel("Message").inputValue();
  const signUrl = message.match(/https?:\/\/\S+\/sign\/contract\/\S+/)![0];
  const ctx = await browser.newContext();
  const owner = await ctx.newPage();
  // Phones without the signature font's backup font fail to load it; typing must still work.
  await owner.addInitScript(() => {
    document.fonts.load = () => Promise.reject(new Error("font load failed"));
  });
  await owner.goto(signUrl);
  await expect(owner.getByRole("heading", { name: "Roofing Contract" })).toBeVisible();
  await expect(main(owner).locator('[aria-busy="false"]')).toHaveCount(1);
  await expect(field(owner, "Printed name")).toHaveValue("Hal Owner");
  // Each box is signed on its own: Next goes to the first empty box from the top.
  await expect(main(owner).getByText("0 of 2 boxes signed")).toBeVisible();
  await main(owner).getByRole("button", { name: "Next: initials on page 1" }).click();
  const panel = owner.getByRole("dialog", { name: "Initials 1 of 2, page 1" });
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: "Apply" }).click();
  await expect(panel.getByText("Draw your initials first.")).toBeVisible();
  await draw(owner, /Initials pad/);
  await panel.getByRole("button", { name: "Apply" }).click();
  await expect(panel).toBeHidden();
  await expect(main(owner).getByText("1 of 2 boxes signed")).toBeVisible();
  const initialsBox = main(owner).getByRole("button", { name: "Initials 1 of 2, page 1, signed. Tap to sign again" });
  await expect(initialsBox.locator("img")).toBeVisible();
  // Typed instead of drawn, in a signature style.
  await main(owner).getByRole("button", { name: "Next: signature on page 1" }).click();
  const sigPanel = owner.getByRole("dialog", { name: "Signature 2 of 2, page 1" });
  await sigPanel.getByRole("button", { name: "Type" }).click();
  await expect(sigPanel.getByLabel("Your name")).toHaveValue("Hal Owner");
  await sigPanel.getByRole("button", { name: "Apply" }).click();
  await expect(main(owner).getByText("2 of 2 boxes signed")).toBeVisible();
  // Tapping a signed box opens it again; Cancel keeps the signature.
  await initialsBox.click();
  await owner.getByRole("dialog", { name: "Initials 1 of 2, page 1" }).getByRole("button", { name: "Cancel" }).click();
  await expect(initialsBox).toBeVisible();
  expect(await fitsPhone(owner)).toBe(true);
  await main(owner).getByRole("button", { name: "Finish and sign" }).click();
  await expect(main(owner).getByText("Check the box to agree to sign electronically.")).toBeVisible();
  await main(owner).getByRole("checkbox").check();
  await main(owner).getByRole("button", { name: "Finish and sign" }).click();
  await expect(main(owner).getByText(/Thank you. Your signature is saved/)).toBeVisible();
  await owner.reload();
  await expect(owner.getByRole("heading", { name: "You've already signed" })).toBeVisible();
  await ctx.close();

  // The rep (Pat) signs, then Pat signs for the company as the owner.
  await page.goto(docUrl);
  await expect(signers.getByText(/Owner 1: Hal Owner · signed by text link/)).toBeVisible();
  await expect(main(page).getByText(/Last day to cancel/)).toBeVisible();
  await expect(main(page).getByRole("heading", { name: "Sign as Sales rep" })).toBeVisible();
  await sign(page, false);
  await expect(main(page).getByRole("heading", { name: "Sign for the company" })).toBeVisible();
  await sign(page, false);
  await expect(main(page).getByRole("heading", { name: "Signed by everyone" })).toBeVisible();

  // The signed PDF: the contract plus the signing record.
  const file = await page.request.get(`${docUrl.replace(/\/jobs\/[^/]+\/documents\//, "/documents/")}/pdf?download=1`);
  expect(file.headers()["content-type"]).toBe("application/pdf");
  expect((await PDFDocument.load(await file.body())).getPageCount()).toBe(2);

  // A download link for the customer.
  await main(page).getByRole("button", { name: "Email the customer a copy" }).click();
  const mail = await main(page).getByRole("region", { name: "Download link for the customer" }).getByRole("link", { name: "Open email app" }).getAttribute("href");
  expect(mail).toMatch(/^mailto:hal%40example\.com\?subject=Your%20signed%20Roofing%20Contract/);
  const copyUrl = decodeURIComponent(mail!).match(/https?:\/\/\S+\/sign\/copy\/\S+/)![0];
  const ctx2 = await browser.newContext();
  const customer = await ctx2.newPage();
  await customer.goto(copyUrl);
  await expect(customer.getByRole("heading", { name: "Your signed Roofing Contract" })).toBeVisible();
  const copy = await customer.request.get(`${copyUrl}/file?download=1`);
  expect(copy.headers()["content-type"]).toBe("application/pdf");
  expect(copy.headers()["content-disposition"]).toContain("attachment");
  await ctx2.close();

  // The job moved to Signed and lists the document.
  await page.goto(jobUrl);
  await expect(section.getByRole("link", { name: "Roofing Contract: Signed" })).toBeVisible();
  await expect(main(page).getByRole("group", { name: "Stage" }).getByRole("button", { name: "Signed", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  // The used contract's boxes can still change; the signed document keeps its own.
  await page.goto("/settings");
  await main(page).getByText("Sales settings", { exact: true }).click();
  await main(page).getByRole("region", { name: "Customer contracts" }).getByRole("link", { name: "Edit boxes" }).click();
  const tips = main(page).getByRole("complementary", { name: "Tips for this contract" });
  await expect(tips.getByText(/add an Owner 2 box yourself next to each Owner 1/i)).toBeVisible();
  await expect(tips.getByText(/Documents already made or signed keep the boxes they were made with/)).toBeVisible();
  await expect(main(page).locator('[aria-busy="false"]')).toHaveCount(1);
  await main(page).getByRole("button", { name: "Owner 1: date signed box", exact: true }).click();
  await main(page).getByRole("button", { name: "Delete box" }).click();
  await page.getByRole("button", { name: "Save boxes" }).click();
  await expect(main(page).getByText("Boxes saved.")).toBeVisible();
  await page.goto(docUrl);
  await expect(main(page).getByRole("heading", { name: "Signed by everyone" })).toBeVisible();
});
