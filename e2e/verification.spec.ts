import { E2E_SETUP_TOKEN } from "./accounts";
import { expect, test } from "./test";

/** Runs against the instance with e-mail verification on. Registration opens once the owner exists. */
test("someone registers and is told to confirm the address before signing in", async ({ page, request, baseURL }) => {
  const owner = { name: "Olga Owner", email: "olga@e2e.test", password: "e2e-first-owner-password" };
  // `request` has its own cookies: the page stays signed out.
  const created = await request.post("/api/setup", { headers: { origin: baseURL! }, data: { ...owner, token: E2E_SETUP_TOKEN } });
  expect(created.status()).toBe(201);

  await page.goto("/register");
  await page.getByRole("textbox", { name: "Name" }).fill("Vera Verify");
  await page.getByRole("textbox", { name: "Email" }).fill("vera@e2e.test");
  await page.getByRole("textbox", { name: "Password" }).fill("vera-password-1");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.getByText("We have sent an email to vera@e2e.test.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Create account" })).toBeHidden();
  await expect(page).toHaveURL(/\/register/);

  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email" }).fill("vera@e2e.test");
  await page.getByRole("textbox", { name: "Password" }).fill("vera-password-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Please verify your email address first.")).toBeVisible();
});
