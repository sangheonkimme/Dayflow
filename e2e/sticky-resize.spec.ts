import { test, expect, type Locator, type Page } from "playwright/test";

const handle = (page: Page) => page.getByRole("button", { name: "오늘의 목표 스티커 크기 조절" });
const size = (grip: Locator) => grip.evaluate((el) => {
  const card = el.closest("li")!;
  return [card.offsetWidth, card.offsetHeight];
});

async function drag(page: Page, grip: Locator, dx: number, dy: number) {
  await grip.scrollIntoViewIfNeeded();
  const box = (await grip.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 6 });
  await page.mouse.up();
}

test("보드에서 스티커를 따로 조절하고 새로고침과 초기화를 지원한다", async ({ page }) => {
  await page.goto("/dashboard");
  const grip = handle(page);
  const other = page.getByRole("button", { name: "감사 메모 스티커 크기 조절" });
  const start = await size(grip);
  const second = await size(other);
  await drag(page, grip, 350, 300);
  await expect.poll(() => size(grip)).toEqual([480, 420]);
  expect(await size(other)).toEqual(second);
  const cards = page.locator('li[id^="sticky-"]');
  await expect(cards).toHaveCount(3);
  expect(await cards.evaluateAll((els) => els.every((a, i) => {
    const r = a.getBoundingClientRect();
    return r.right <= a.parentElement!.getBoundingClientRect().right + 1 && els.slice(i + 1).every((b) => {
      const s = b.getBoundingClientRect();
      return r.right <= s.left || r.bottom <= s.top;
    });
  }))).toBe(true);
  await page.reload();
  await expect.poll(() => size(grip)).toEqual([480, 420]);
  await drag(page, grip, -330, -300);
  await expect.poll(() => size(grip)).toEqual([180, 140]);
  await grip.press("ArrowRight");
  await grip.press("ArrowDown");
  expect(await size(grip)).toEqual([190, 150]);
  await grip.dblclick();
  await expect.poll(() => size(grip)).toEqual(start);
});

test("모바일은 가로를 유지하고 세로만 늘리며 두 번 탭하면 복원한다", async ({ browser, baseURL }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await page.goto(`${baseURL}/dashboard/memo`);
  const grip = handle(page);
  const [width, height] = await size(grip);
  const box = (await grip.boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const touch = (x: number, y: number) => [{ x: box.x + 22 + x, y: box.y + 22 + y }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: touch(0, 0) });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: touch(60, 90) });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(() => size(grip)).toEqual([width, height + 90]);
  await page.reload();
  await expect.poll(() => size(grip)).toEqual([width, height + 90]);
  await grip.tap();
  await grip.tap();
  await expect.poll(() => size(grip)).toEqual([width, height]);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.close();
});

test("무료 스티커 3장에서는 추가만 막고 삭제하면 한 자리를 다시 쓸 수 있다", async ({ page }) => {
  await page.goto("/dashboard");
  const board = page.getByRole("region", { name: "내 보드" });
  const add = board.getByRole("button", { name: "스티커", exact: true });
  await expect(add).toBeDisabled();
  const first = board.getByLabel("스티커 제목", { exact: true }).first();
  await first.fill("수정한 제목");
  await first.blur();
  await board.getByRole("button", { name: /수정한 제목.*스티커 떼기/ }).click();
  await expect(add).toBeEnabled();
  await add.click();
  await expect(add).toBeDisabled();
  await expect(board.getByText("스티커 3 / 3")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard/memo");
  await expect(page.getByText("3 / 3", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "스티커 붙이기" })).toHaveCount(0);
});
