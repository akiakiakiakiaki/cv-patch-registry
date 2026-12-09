import { E2E_SETUP_TOKEN } from "./accounts";
import { expect, test } from "./test";

/**
 * Runs against the empty instance. The setup route signs the owner in with a server-side call, so the session cookie
 * only reaches the browser if the cookie plugin of @mi/next can write through Next.js in the production build.
 */
test("the setup signs the owner in with a cookie the server reads again", async ({ page, baseURL }) => {
  const owner = { name: "Olga Owner", email: "olga@e2e.test", password: "e2e-first-owner-password" };
  const created = await page.request.post("/api/setup", { headers: { origin: baseURL! }, data: { ...owner, token: E2E_SETUP_TOKEN } });
  expect(created.status()).toBe(201);
  expect(created.headers()["set-cookie"]).toContain("better-auth.session_token=");

  // Read by the library's route handlers ...
  const session = await page.request.get("/api/auth/get-session");
  expect(await session.json()).toMatchObject({ user: { email: owner.email, role: "owner" } });
  // ... and by a server page that only admins get.
  await page.goto("/admin/users");
  await expect(page.getByRole("cell", { name: owner.email })).toBeVisible();
});
