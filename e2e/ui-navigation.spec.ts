import { expect, test } from "playwright/test";

test("거래 보기 옵션은 방향키로 포커스하고 Enter로 선택한다", async ({ page }) => {
  await page.goto("/dashboard/txns");
  const view = page.getByRole("group", { name: "보기", exact: true });
  const list = view.getByRole("button", { name: "내역", exact: true });
  const analysis = view.getByRole("button", { name: "분석", exact: true });
  await list.focus();

  await page.keyboard.press("ArrowRight");
  await expect(analysis).toBeFocused();
  await expect(list).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("ArrowRight");
  await expect(list).toBeFocused();
  await page.keyboard.press("End");
  await expect(analysis).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(analysis).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("region", { name: "월별 추이", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "분류별 지출", exact: true })).toBeVisible();
});
