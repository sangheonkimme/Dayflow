import { expect, test } from "playwright/test";

test.use({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});

test("거래를 끝까지 밀다가 터치가 취소되면 원래 행으로 돌아온다", async ({ page }) => {
  await page.goto("/dashboard/txns");
  const tabs = page.getByRole("navigation", { name: "탭", exact: true });
  await tabs.getByRole("button", { name: "거래 기록하기" }).tap();
  const quick = page.getByRole("dialog", { name: "빠른 기록" });
  await quick.getByLabel("한 줄 기록").fill("모바일 스와이프 확인 4800");
  await quick.getByRole("button", { name: "저장", exact: true }).tap();
  await expect(quick).toBeHidden();

  const row = page.getByRole("region", { name: "내역", exact: true })
    .getByRole("button", { name: /모바일 스와이프 확인/ });
  await row.scrollIntoViewIfNeeded();
  const originalX = await row.evaluate((element) => element.getBoundingClientRect().x);
  await row.evaluate((element) => {
    const sendTouch = (type: string, clientX: number) => {
      const touch = new Touch({ identifier: 1, target: element, clientX, clientY: 100 });
      element.dispatchEvent(new TouchEvent(type, {
        bubbles: true,
        touches: [touch],
        changedTouches: [touch],
      }));
    };
    sendTouch("touchstart", 380);
    sendTouch("touchmove", -180);
  });
  const currentX = () => row.evaluate((element) => element.getBoundingClientRect().x);
  await expect.poll(currentX).toBeLessThan(originalX - 150);
  await row.dispatchEvent("touchcancel");
  await expect.poll(currentX).toBeCloseTo(originalX, 0);
  await row.tap();
  await expect(page.getByRole("dialog", { name: "거래 수정" })).toBeVisible();
});
