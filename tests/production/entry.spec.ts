import { expect, test } from "playwright/test";

test("운영 빌드의 랜딩에서 PC 로그인 화면으로 이동한다", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await page.locator("footer").getByRole("link", { name: "로그인", exact: true }).click();
  await expect(page).toHaveURL("/login");
  await expect(page.locator('input[type="email"]')).toBeEditable();
  await expect(page.locator('input[type="password"]')).toBeEditable();
});

test("비로그인 모바일 방문자는 메모 링크를 보존한 채 로그인으로 이동한다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const path = "/dashboard/memo?id=42";
  const response = await page.request.get(path, { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  const expected = new URL("/login", response.url());
  expected.searchParams.set("next", path);
  expect(new URL(response.headers().location, response.url()).href).toBe(expected.href);

  await page.goto(path);
  await expect(page).toHaveURL(expected.href);
  await expect(page.locator('input[type="email"]')).toBeEditable();
  await expect(page.locator('input[type="password"]')).toBeEditable();
});

test("루트로 돌아온 Google 인증 요청은 랜딩 HTML을 받기 전에 콜백으로 이동한다", async ({ request }) => {
  const response = await request.get("/?code=test-google-code", { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  const callback = new URL(response.headers().location, response.url());
  expect(callback.pathname).toBe("/auth/callback");
  expect(callback.searchParams.get("code")).toBe("test-google-code");
});
