import { expect, test } from "./test";

/** A fresh account for each test: changing the password signs out the account's other sessions. */
async function register(page: import("@playwright/test").Page, name: string) {
  const email = `${name.toLowerCase().replace(/\W/g, "")}-${Date.now()}@e2e.test`;
  await page.goto("/register");
  await page.getByRole("textbox", { name: "Name" }).fill(name);
  await expect(page.getByText("This name is free.")).toBeVisible();
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByRole("textbox", { name: "Password" }).fill("first-password-1");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByRole("dialog", { name: "Welcome aboard!" }).getByRole("button", { name: "Get started" }).click();
  return email;
}

test("a display name that is taken is refused while typing", async ({ page }) => {
  await page.goto("/register");
  await page.getByRole("textbox", { name: "Name" }).fill("uwe user");
  await expect(page.getByText("This name is already taken. Please choose another one.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Create account" })).toBeDisabled();
});

test("settings change the name, the picture and the password", async ({ page }) => {
  const stamp = Date.now();
  const email = await register(page, `Sam ${stamp}`);
  await page.getByRole("button", { name: `Sam ${stamp}` }).hover();
  await page.getByRole("menuitem", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/settings$/);

  const name = page.getByRole("textbox", { name: "Display name" });
  await name.fill(`Sam Synth ${stamp}`);
  await expect(page.getByText("This name is free.")).toBeVisible();
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByText("Your name has been saved.")).toBeVisible();
  await expect(page.getByRole("button", { name: `Sam Synth ${stamp}` })).toBeVisible();

  await page.getByLabel("Upload picture").setInputFiles("public/proton.png");
  const crop = page.getByRole("dialog", { name: "Choose the part to show" });
  await expect(crop.getByRole("slider", { name: "Zoom" })).toBeVisible();
  await crop.getByRole("button", { name: "Save picture" }).click();
  await expect(page.getByText("Your picture has been saved.")).toBeVisible();
  const headerPicture = page.getByRole("button", { name: `Sam Synth ${stamp}` }).locator("img");
  await expect(headerPicture).toHaveAttribute("src", /\/api\/users\/.+\/avatar\?v=/);
  await expect.poll(() => headerPicture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(256);

  await page.getByLabel("Current password").fill("first-password-1");
  await page.getByLabel("New password").fill("second-password-2");
  await page.getByLabel("Repeat password").fill("second-password-2");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText(/Your password has been changed/)).toBeVisible();

  await page.getByRole("button", { name: `Sam Synth ${stamp}` }).hover();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await page.getByRole("link", { name: "Sign in" }).click();
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByRole("textbox", { name: "Password" }).fill("second-password-2");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("button", { name: `Sam Synth ${stamp}` })).toBeVisible();
});
