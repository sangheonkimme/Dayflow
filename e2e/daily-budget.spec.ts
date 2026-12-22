import { test, expect } from "playwright/test";

for (const mobile of [false, true]) {
  test(`${mobile ? "모바일" : "PC"} 하루 예산과 날짜를 유지하는 자주 쓰는 기록`, async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    await page.clock.setFixedTime(new Date("2026-12-15T10:00:00+09:00"));
    await page.goto("/dashboard");
    await expect(page.getByText(/오늘의 예산/).first()).toBeVisible();
    await expect(page.getByText(/예정 구독료/).first()).toBeVisible();
    await page.goto("/dashboard/txns");
    await page.getByRole("button", { name: mobile ? "거래 기록하기" : "기록 추가", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: mobile ? "빠른 기록" : "거래", exact: true });
    const input = dialog.getByLabel("한 줄 기록");
    await input.fill("어제");
    await dialog.getByRole("group", { name: "자주 쓰는 기록" }).getByRole("button").first().click();
    await expect(input).toHaveValue(/^어제 .+ [\d,]+$/);
    await dialog.getByRole("button", { name: "자세히 입력" }).click();
    await expect(page.getByRole("dialog").locator('input[type="date"]')).toHaveValue("2026-12-14");
  });
}
