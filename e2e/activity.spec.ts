import { expect, test } from "./test";
import { E2E_ACCOUNTS, signedInState } from "./accounts";

test.describe("sign-in limits", () => {
  test("repeated wrong passwords from one address are slowed down", async ({ page }) => {
    await page.goto("/login");
    // The library locks an address after 5 wrong passwords for 15 minutes, so no test account is used here.
    const email = `locked-${Date.now()}@e2e.test`;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      await page.getByRole("textbox", { name: "Email" }).fill(email);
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

  // T-019 brings the activity entries of auth events back.
  test.skip("shows the owner what accounts did (T-019)", async ({ page }) => {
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
