import { expect, test } from "playwright/test";

test("캘린더는 일정 입력창을 열고 닫아도 날짜와 선택 목록의 위치를 유지한다", async ({ page }) => {
  await page.goto("/dashboard/calendar");
  const main = page.getByRole("main");
  const today = main.locator('button[aria-current="date"]');
  const day = main.getByRole("region", { name: /월 .*일.*요일/ });
  await expect(today).toHaveAttribute("aria-pressed", "true");
  for (const width of [1280, 1024, 790]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(day).toBeVisible();
    const position = () => day.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return [rect.left + window.scrollX, rect.top + window.scrollY, rect.width];
    });
    const before = await position();
    await day.getByRole("button", { name: /일에 일정 추가/ }).click();
    const dialog = page.getByRole("dialog", { name: "일정", exact: true });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    expect(await position()).toEqual(before);
    expect(await main.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
});
