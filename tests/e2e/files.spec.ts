import { expect, test, type Page } from "@playwright/test";

import { addCrewMember, jobFilePaths, signedInClient } from "./admin";
import { PNG, PASSWORD, createContact, createJobFromContact, field, signUpWithCompany } from "./helpers";

const main = (page: Page) => page.getByRole("main");
const section = (page: Page) => main(page).getByRole("region", { name: "Photos & documents" });

const photo = (name: string) => ({ name, mimeType: "image/png", buffer: PNG });
const PDF = { name: "Signed contract.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF\n") };

test("upload photos and a document, view, delete", async ({ page }) => {
  await signUpWithCompany(page);
  await createContact(page, "Gina", "Hart", "9 Birch Ln");
  await createJobFromContact(page, "8000");
  await expect(section(page).getByText("No photos or documents yet.")).toBeVisible();

  await section(page).getByLabel("Add photos").setInputFiles([photo("roof-1.png"), photo("roof-2.png")]);
  const grid = section(page).getByRole("list", { name: "Photos" });
  await expect(grid.getByRole("button")).toHaveCount(2);
  await expect(main(page).getByRole("list", { name: "Timeline" }).getByText("Added 2 photos")).toBeVisible();

  // Thumbnails actually load from Storage
  await expect
    .poll(() => grid.locator("img").first().evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
    .toBe(true);

  // Unsupported type is refused before upload
  await section(page)
    .getByLabel("Add document")
    .setInputFiles({ name: "virus.exe", mimeType: "application/x-msdownload", buffer: Buffer.from("MZ") });
  await expect(section(page).getByText(/isn't supported/)).toBeVisible();

  await section(page).getByLabel("Add document").setInputFiles(PDF);
  const docs = section(page).getByRole("list", { name: "Documents" });
  await expect(docs.getByRole("link", { name: /Signed contract\.pdf/ })).toHaveAttribute("href", /\/storage\/v1\/object\/sign\/job-files\//);
  await expect(main(page).getByRole("list", { name: "Timeline" }).getByText("Added 1 document")).toBeVisible();

  // Viewer: open, step, close
  await grid.getByRole("button").first().click();
  const viewer = page.getByRole("dialog", { name: "Photo viewer" });
  await expect(viewer.getByText(/^1 \/ 2/)).toBeVisible();
  await viewer.getByRole("button", { name: "Next photo" }).click();
  await expect(viewer.getByText(/^2 \/ 2/)).toBeVisible();
  await viewer.getByRole("button", { name: "Close" }).click();
  await expect(viewer).toBeHidden();

  // Delete a photo from the viewer, and the document
  await grid.getByRole("button").first().click();
  page.once("dialog", (d) => d.accept());
  await viewer.getByRole("button", { name: "Delete photo" }).click();
  await expect(viewer).toBeHidden();
  await expect(grid.getByRole("button")).toHaveCount(1);
  page.once("dialog", (d) => d.accept());
  await docs.getByRole("button", { name: "Delete Signed contract.pdf" }).click();
  await expect(section(page).getByRole("list", { name: "Documents" })).toHaveCount(0);

  // Still there after reload
  await page.reload();
  await expect(section(page).getByRole("list", { name: "Photos" }).getByRole("button")).toHaveCount(1);
});

test("drag and drop photos and documents together", async ({ page }) => {
  await signUpWithCompany(page);
  await createContact(page, "Dora", "Drop", "4 Elm St");
  await createJobFromContact(page, "3000");
  const dataTransfer = (files: { name: string; mimeType: string; buffer: Buffer }[]) =>
    page.evaluateHandle(
      (list) => {
        const dt = new DataTransfer();
        for (const f of list) {
          const bytes = Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0));
          dt.items.add(new File([bytes], f.name, { type: f.type }));
        }
        return dt;
      },
      files.map((f) => ({ name: f.name, type: f.mimeType, data: f.buffer.toString("base64") })),
    );
  const hint = section(page).getByText("Drop files to add them to this job");
  const target = section(page).getByText("No photos or documents yet.");

  // Hover shows the hint; leaving hides it.
  const good = await dataTransfer([photo("roof.png"), PDF]);
  await target.dispatchEvent("dragover", { dataTransfer: good });
  await expect(hint).toBeVisible();
  await target.dispatchEvent("dragleave", { dataTransfer: good });
  await expect(hint).toHaveCount(0);

  // One bad file stops the batch, with the same message as the pickers.
  const exe = { name: "virus.exe", mimeType: "application/x-msdownload", buffer: Buffer.from("MZ") };
  await target.dispatchEvent("drop", { dataTransfer: await dataTransfer([photo("roof.png"), exe]) });
  await expect(section(page).getByText(/isn't supported/)).toBeVisible();

  await target.dispatchEvent("drop", { dataTransfer: good });
  const photos = section(page).getByRole("list", { name: "Photos" });
  await expect(photos.getByRole("button")).toHaveCount(1);
  await expect(section(page).getByRole("link", { name: /Signed contract\.pdf/ })).toBeVisible();
  await expect(main(page).getByRole("list", { name: "Timeline" }).getByText("Added 1 photo and 1 document")).toBeVisible();

  // Dragging a photo that's already on the page doesn't upload a copy.
  await photos.locator("img").dispatchEvent("dragstart", { dataTransfer: good });
  await photos.dispatchEvent("dragover", { dataTransfer: good });
  await expect(hint).toHaveCount(0);
  await photos.dispatchEvent("drop", { dataTransfer: good });
  await page.waitForTimeout(500);
  await expect(section(page).getByText(/^(Uploading|Saving)/)).toHaveCount(0);
  await expect(photos.getByRole("button")).toHaveCount(1);
});

test("crew upload to their job; another company can't list, download or upload its files", async ({ page, browser }) => {
  const { email: ownerEmail } = await signUpWithCompany(page, "Photo Co");
  await createContact(page, "Hal", "Ives", "3 Cedar Ct");
  await createJobFromContact(page, "3000");
  const jobUrl = page.url();
  await section(page).getByLabel("Add photos").setInputFiles(photo("owner.png"));
  await expect(section(page).getByRole("list", { name: "Photos" }).getByRole("button")).toHaveCount(1);

  const crew = await addCrewMember(ownerEmail, "Sam Crew");
  await page.reload(); // added behind the app's back
  await main(page).getByRole("combobox", { name: "Assign someone" }).selectOption({ label: "Sam Crew (Crew)" });
  await page.getByRole("button", { name: "Assign" }).click();
  await expect(main(page).getByRole("list", { name: "Assigned" }).getByText("Sam Crew")).toBeVisible();

  const ctx = await browser.newContext();
  const crewPage = await ctx.newPage();
  await crewPage.goto("/login");
  await field(crewPage, "Email").fill(crew.email);
  await field(crewPage, "Password").fill(PASSWORD);
  await crewPage.getByRole("button", { name: "Log in" }).click();
  await expect(crewPage).toHaveURL(/\/jobs$/);
  await crewPage.goto(jobUrl);

  // Crew sees the owner's photo, can add their own, and can't delete the owner's
  const grid = section(crewPage).getByRole("list", { name: "Photos" });
  await expect(grid.getByRole("button")).toHaveCount(1);
  await section(crewPage).getByLabel("Take photo").setInputFiles(photo("done.png"));
  await expect(grid.getByRole("button")).toHaveCount(2);
  await expect(grid.getByRole("button", { name: /by Sam Crew/ })).toBeVisible();
  await grid.getByRole("button", { name: /by Pat Roofer/ }).click();
  const viewer = crewPage.getByRole("dialog", { name: "Photo viewer" });
  await expect(viewer.getByRole("img")).toBeVisible();
  await expect(viewer.getByRole("button", { name: "Delete photo" })).toHaveCount(0);
  await viewer.getByRole("button", { name: "Close" }).click();
  await grid.getByRole("button", { name: /by Sam Crew/ }).click();
  await expect(viewer.getByRole("button", { name: "Delete photo" })).toBeVisible();
  await ctx.close();

  // Another company's user can't list or download these files through the Storage API
  const jobId = new URL(jobUrl).pathname.split("/").pop()!;
  const paths = await jobFilePaths(jobId);
  expect(paths.length).toBeGreaterThan(0);
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  const { email: otherEmail } = await signUpWithCompany(otherPage, "Snoop Roofing");
  await other.close();
  const snoop = await signedInClient(otherEmail);
  const folder = paths[0].split("/").slice(0, 2).join("/");
  const { data: listed } = await snoop.storage.from("job-files").list(folder);
  expect(listed ?? []).toHaveLength(0);
  for (const path of paths) {
    const { data, error } = await snoop.storage.from("job-files").download(path);
    expect(data).toBeNull();
    expect(error).not.toBeNull();
  }
  const { error: uploadError } = await snoop.storage
    .from("job-files")
    .upload(`${folder}/00000000-0000-4000-8000-000000000000.png`, PNG, { contentType: "image/png" });
  expect(uploadError).not.toBeNull();
});
