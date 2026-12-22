import { expect, logIn, register, test } from "./helpers";

test("an account logs in through the form and lands on the homepage", async ({ page, request }) => {
  const { email } = await register(request);
  await logIn(page, email, "/");
});

test("login page links to register", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Sign up" }).click();
  await expect(page).toHaveURL("/register");
});
