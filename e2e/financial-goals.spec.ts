import { test, expect } from "playwright/test";

for (const mobile of [false, true]) {
  test((mobile ? "모바일" : "PC") + " 저축 목표 진행률·수정·삭제와 Pro 안내", async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 360, height: 800 });
    await page.clock.setFixedTime(new Date("2026-12-18T12:00:00+09:00"));
    await page.goto("/dashboard/txns");
    const tools = page.getByRole("region", { name: "거래 관리" });
    await tools.getByRole("button", { name: "저축 목표" }).click();
    await tools.getByLabel("목표 이름").fill("여행 자금");
    await tools.getByLabel("목표 금액").fill("100000");
    await tools.getByLabel("모은 금액").fill("20000");
    await tools.getByLabel("목표일").fill("2027-02-28");
    await tools.getByText("목표 추가").click();
    await expect(tools.getByText("여행 자금 · 20%")).toBeVisible();
    await expect(tools.getByText(/매월 ₩26,667 필요/)).toBeVisible();
    await expect(tools.getByText("목표 추가")).toHaveCount(0);
    await tools.getByText("목표 수정").click();
    await tools.getByLabel("모은 금액").fill("100000");
    await tools.getByText("목표 저장").click();
    await expect(tools.getByText("목표 달성!")).toBeVisible();
    await tools.getByText("삭제", { exact: true }).click();
    await tools.getByText("삭제 확정").click();
    await expect(tools.getByText("목표 추가")).toBeVisible();
    expect(await tools.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    if (!mobile) await page.getByText("분석", { exact: true }).first().click();
    await page.locator("summary").filter({ hasText: "분류별 지출 비교" }).click();
    await expect(page.getByText(/Pro에서는 분류별로/)).toBeVisible();
    await page.goto("/dashboard");
    await page.getByRole("button", { name: /홈 위젯 편집/ }).click();
    await expect(page.getByText(/Pro에서는 홈 위젯/)).toBeVisible();
  });
}
