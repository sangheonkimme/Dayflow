import { expect, test } from "playwright/test";

for (const width of [1440, 320]) {
  test(`회원가입 ${width}px에서 Enter로 누락된 입력을 확인하고 수정한다`, async ({ page }) => {
    await page.setViewportSize({ width, height: 840 });
    await page.goto("/signup");
    const form = page.locator("form");
    const email = form.locator('input[autocomplete="email"]');
    await email.press("Enter");
    await expect(form.locator('input[aria-invalid="true"]')).toHaveCount(4);
    await expect(email).toHaveAccessibleDescription(/.+/);
    await email.fill("test@example.com");
    await expect(email).not.toHaveAttribute("aria-invalid", "true");
    await expect(form.locator('input[aria-invalid="true"]')).toHaveCount(3);
    expect(await form.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  });
}
