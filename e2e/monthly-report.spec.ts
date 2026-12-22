import { expect, test } from "playwright/test";

for (const mobile of [false, true]) {
  test(`${mobile ? "모바일" : "PC"} 거래에서 이달 소비 리포트를 읽는다`, async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    await page.clock.setFixedTime(new Date("2026-12-18T12:00:00+09:00"));
    await page.goto("/dashboard/txns");
    if (!mobile) await page.getByText("분석", { exact: true }).first().click();
    const report = page.getByRole("region", { name: "12월 소비 리포트" });
    await expect(report.getByText("무지출", { exact: true })).toBeVisible();
    await expect(report.getByText("월말 예상 수지")).toBeVisible();
  });
}

test("결제 알림을 켜면 홈에 사흘 이내 결제를 표시한다", async ({ page }) => {
  await page.goto("/dashboard/settings?tab=notifications");
  const toggle = page.getByRole("switch", { name: "정기 구독 결제 알림" });
  await toggle.click();
  await expect(toggle).toBeChecked();
  await page.goto("/dashboard");
  await expect(page.getByRole("region", { name: "구독 결제 알림" }).getByText("Netflix")).toBeVisible();
});
