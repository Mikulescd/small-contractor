import { expect, test, type Page } from "@playwright/test";

import { PNG, field, signUpWithCompany } from "./helpers";

const main = (page: Page) => page.getByRole("main");

test("owner edits the company name, phone, email and logo", async ({ page }) => {
  await signUpWithCompany(page, "Old Name Roofing");
  await page.goto("/settings");
  await main(page).getByText("Company profile", { exact: true }).click();

  await expect(field(page, "Company name")).toHaveValue("Old Name Roofing");
  await field(page, "Company name").fill("");
  await field(page, "Company phone").fill("123");
  await page.getByRole("button", { name: "Save company profile" }).click();
  await expect(main(page).getByText("Enter your company name")).toBeVisible();
  await expect(main(page).getByText("Enter a phone number with at least 7 digits")).toBeVisible();

  await field(page, "Company name").fill("New Name Roofing");
  await field(page, "Company phone").fill("555 987 6543");
  await field(page, "Company email").fill("office@newname.example");
  await page.getByRole("button", { name: "Save company profile" }).click();
  await expect(main(page).getByText("Company profile saved.")).toBeVisible();

  const logo = main(page).getByRole("region", { name: "Logo" });
  await logo
    .getByLabel("Add logo")
    .setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hi") });
  await expect(logo.getByText(/Use a PNG, JPG or WebP/)).toBeVisible();
  await logo.getByLabel("Add logo").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: PNG });
  const image = logo.getByRole("img", { name: "Company logo" });
  await expect(image).toBeVisible();
  const loaded = (img: HTMLImageElement) => img.complete && img.naturalWidth > 0;
  await expect.poll(() => image.evaluate(loaded)).toBe(true);
  const firstSrc = await image.getAttribute("src");
  await logo.getByLabel("Replace logo").setInputFiles({ name: "logo2.png", mimeType: "image/png", buffer: PNG });
  await expect(image).not.toHaveAttribute("src", firstSrc!);
  await expect(logo.getByText("Uploading…")).toHaveCount(0);

  // Everyone's More page shows the new name and logo.
  await page.goto("/more");
  await expect(main(page).getByText("New Name Roofing")).toBeVisible();
  const moreLogo = main(page).getByRole("img", { name: "Company logo" });
  await expect.poll(() => moreLogo.evaluate(loaded)).toBe(true);

  await page.goto("/settings");
  await main(page).getByText("Company profile", { exact: true }).click();
  await expect(field(page, "Company phone")).toHaveValue("555 987 6543");
  await expect(field(page, "Company email")).toHaveValue("office@newname.example");
  page.once("dialog", (d) => d.accept());
  await logo.getByRole("button", { name: "Remove logo" }).click();
  await expect(logo.getByText("No logo yet")).toBeVisible();
});
