import { expect, test } from "./test";
import { E2E_ACCOUNTS, signedInState } from "./accounts";

test.describe("sign-in limits", () => {
  test("repeated wrong passwords from one address are slowed down", async ({ page }) => {
    await page.goto("/login");
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await page.getByRole("textbox", { name: "Email" }).fill("member@e2e.test");
      await page.getByRole("textbox", { name: "Password" }).fill(`wrong-${attempt}`);
      await page.getByRole("button", { name: "Sign in" }).click();
      // The form's message; Next.js's empty route announcer is an alert too.
      await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toBeVisible();
    }
    await expect(page.getByText("Too many attempts. Please wait a moment and try again.")).toBeVisible();
  });
});

test.describe("activity log", () => {
  test.use({ storageState: signedInState("owner") });

  test("shows the owner what accounts did", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: E2E_ACCOUNTS.owner.name }).hover();
    await page.getByRole("menuitem", { name: "Admin" }).click();
    await page.getByRole("link", { name: "Activity" }).click();
    await expect(page.getByRole("heading", { name: "Activity" })).toBeVisible();
    const memberSignIn = page.getByRole("row").filter({ hasText: E2E_ACCOUNTS.member.name }).filter({ hasText: "Signed in" });
    await expect(memberSignIn.first()).toBeVisible();

    await page.getByRole("combobox", { name: "Category" }).click();
    await page.getByRole("option", { name: "Administration" }).click();
    await expect(page.getByRole("row").filter({ hasText: "Signed in" })).toHaveCount(0);
  });
});
