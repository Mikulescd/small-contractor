import { expect, test, type Page } from "@playwright/test";

import { field, signUpWithCompany } from "./helpers";

const main = (page: Page) => page.getByRole("main");

async function openNewContact(page: Page) {
  await page.goto("/contacts");
  // Only the visible one (floating button on phones, header button on desktop) is in the a11y tree.
  await main(page).getByRole("link", { name: "New contact" }).click();
  await expect(page.getByRole("heading", { name: "New contact" })).toBeVisible();
}

test("create, search, view, edit and delete a contact with addresses", async ({ page }) => {
  await signUpWithCompany(page);

  await page.goto("/contacts");
  await expect(main(page).getByText("No contacts yet. Add your first one.")).toBeVisible();

  // Validation: a person needs a name
  await openNewContact(page);
  await page.getByRole("button", { name: "Save contact" }).click();
  await expect(page.getByText("Enter a first or last name")).toBeVisible();

  // Create with phone, email and first address
  await field(page, "First name").fill("Alice");
  await field(page, "Last name").fill("Smith");
  await field(page, "Phone").fill("555 123 4567");
  await field(page, "Email").fill("Alice@Example.com");
  await field(page, "Lead source").fill("Door knock");
  await field(page, "Street").fill("12 Oak St");
  await field(page, "City").fill("Denver");
  await field(page, "State").fill("CO");
  await field(page, "ZIP").fill("80202");
  await page.getByRole("button", { name: "Save contact" }).click();

  // Detail page
  await expect(page.getByRole("heading", { name: "Alice Smith" })).toBeVisible();
  await expect(main(page).getByRole("link", { name: "Call" })).toHaveAttribute("href", "tel:5551234567");
  await expect(main(page).getByRole("link", { name: "Text" })).toHaveAttribute("href", "sms:5551234567");
  await expect(main(page).getByRole("link", { name: "Email" })).toHaveAttribute("href", "mailto:alice@example.com");
  await expect(main(page).getByText("(555) 123-4567")).toBeVisible();
  await expect(main(page).getByText("12 Oak St, Denver, CO 80202")).toBeVisible();
  await expect(main(page).getByRole("link", { name: "Open 12 Oak St in maps" })).toHaveAttribute(
    "href",
    /google\.com\/maps\/search\/\?api=1&query=12%20Oak%20St/,
  );

  // Add a second address
  await main(page).getByRole("link", { name: "Add address" }).click();
  await field(page, "Street").fill("99 Pine Rd");
  await page.getByRole("button", { name: "Add address" }).click();
  await expect(main(page).getByText("99 Pine Rd", { exact: true })).toBeVisible();

  // Edit it, then delete it
  await main(page).getByRole("link", { name: "Edit 99 Pine Rd" }).click();
  await field(page, "City").fill("Boulder");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(main(page).getByText("99 Pine Rd, Boulder")).toBeVisible();
  await main(page).getByRole("link", { name: "Edit 99 Pine Rd" }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete address" }).click();
  await expect(page.getByRole("heading", { name: "Alice Smith" })).toBeVisible();
  await expect(main(page).getByText("99 Pine Rd")).toHaveCount(0);

  // Add a business contact for search
  await openNewContact(page);
  await page.getByRole("radio", { name: "Business" }).check({ force: true });
  await field(page, "Business name").fill("Acme Gutters");
  await field(page, "Phone").fill("(303) 555-0000");
  await page.getByRole("button", { name: "Save contact" }).click();
  await expect(page.getByRole("heading", { name: "Acme Gutters" })).toBeVisible();

  // List + search (by name, by phone in a different format, no match)
  await page.goto("/contacts");
  const list = main(page).getByRole("list", { name: "Contacts" });
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await expect(list.getByText("(555) 123-4567 · Denver")).toBeVisible();
  const search = page.getByRole("searchbox", { name: "Search contacts" });
  await search.fill("smith");
  await expect(page).toHaveURL(/\?q=smith$/);
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list.getByText("Alice Smith")).toBeVisible();
  await search.fill("123-45");
  await expect(page).toHaveURL(/\?q=123-45$/);
  await expect(list.getByText("Alice Smith")).toBeVisible();
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await search.fill("nobody here");
  await expect(main(page).getByText("No contacts match “nobody here”.")).toBeVisible();
  await search.fill("");
  await expect(page).toHaveURL(/\/contacts$/);
  await expect(list.getByRole("listitem")).toHaveCount(2);

  // Edit Alice
  await list.getByRole("link", { name: /Alice Smith/ }).click();
  await main(page).getByRole("link", { name: "Edit", exact: true }).click();
  await field(page, "First name").fill("Alicia");
  await field(page, "Notes").fill("Prefers texts.\nDog in yard.");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: "Alicia Smith" })).toBeVisible();
  await expect(main(page).getByText("Dog in yard.")).toBeVisible();

  // Delete Alicia
  await main(page).getByRole("link", { name: "Edit", exact: true }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete contact" }).click();
  await expect(page).toHaveURL(/\/contacts$/);
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list.getByText("Acme Gutters")).toBeVisible();
});

test("another company can't see or open your contacts", async ({ page, browser }) => {
  await signUpWithCompany(page, "Company A");
  await page.goto("/contacts/new");
  await field(page, "First name").fill("Secret");
  await field(page, "Last name").fill("Customer");
  await page.getByRole("button", { name: "Save contact" }).click();
  await expect(page.getByRole("heading", { name: "Secret Customer" })).toBeVisible();
  const contactUrl = page.url();

  const other = await browser.newContext();
  const pageB = await other.newPage();
  await signUpWithCompany(pageB, "Company B");
  await pageB.goto("/contacts");
  await expect(pageB.getByRole("main").getByText("No contacts yet.")).toBeVisible();
  await pageB.goto(contactUrl);
  await expect(pageB.getByRole("heading", { name: "Not found" })).toBeVisible();
  await expect(pageB.getByText("Secret Customer")).toHaveCount(0);
  await pageB.goto(`${contactUrl}/edit`);
  await expect(pageB.getByRole("heading", { name: "Not found" })).toBeVisible();
  await other.close();
});
