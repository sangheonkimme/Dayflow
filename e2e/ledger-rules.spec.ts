import { test, expect } from "playwright/test";

for (const mobile of [false, true]) {
  test(`${mobile ? "모바일" : "PC"} 반복 거래·분류별 예산·플랜 안내`, async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 360, height: 800 });
    await page.clock.setFixedTime(new Date("2026-12-21T09:00:00+09:00"));
    await page.goto("/dashboard/txns");
    const tools = page.getByRole("region", { name: "거래 관리" });
    await tools.getByRole("button", { name: "반복 거래" }).click();
    await tools.getByLabel("거래명").fill("반복테스트");
    await tools.getByLabel("금액").fill("32000");
    await tools.getByText("반복 등록", { exact: true }).click();
    await expect(tools.getByText(/다음 2027-01-21/)).toBeVisible();
    await tools.getByText("분류별 예산", { exact: true }).click();
    for (const category of ["식비", "쇼핑", "주거"]) {
      await tools.getByLabel("거래 분류").selectOption(category);
      await tools.getByLabel("금액").fill("100");
      await tools.getByText("예산 추가", { exact: true }).click();
    }
    await expect(tools.getByText(/무료 한도/)).toBeVisible();
    await expect(tools.getByText(/이번 달 예산 초과/)).toBeVisible();
    await tools.getByText("금액 수정", { exact: true }).first().click();
    await tools.getByLabel("식비 새 금액").fill("888888");
    await tools.getByText("금액 저장").click();
    await expect(tools.getByText(/식비 · ₩888,888/)).toBeVisible();
    await tools.getByText("삭제", { exact: true }).last().click();
    await tools.getByText("삭제 확정").click();
    await expect(tools.getByText("예산 추가", { exact: true })).toBeVisible();
    expect(await tools.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await tools.getByRole("button", { name: /연간 분석/ }).click();
    await expect(tools.getByText(/Pro에서는 한 해/)).toBeVisible();
  });
}
