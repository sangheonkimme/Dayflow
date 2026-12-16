import { expect, test, type Page } from "playwright/test";

test.use({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  contextOptions: { reducedMotion: "reduce" },
});

async function resizeVisualViewport(page: Page, height: number, offsetTop = 0, scale = 1) {
  await page.evaluate(async ({ height, offsetTop, scale }) => {
    const viewport = window.visualViewport!;
    // Playwright's mobile context does not open a native keyboard.
    Object.defineProperties(viewport, {
      height: { configurable: true, value: height },
      offsetTop: { configurable: true, value: offsetTop },
      scale: { configurable: true, value: scale },
    });
    viewport.dispatchEvent(new Event("resize"));
    await new Promise<void>((resolve) => requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve());
    }));
  }, { height, offsetTop, scale });
}

test("키보드가 시트를 가려도 포커스된 메모와 저장 버튼이 보인다", async ({ page }) => {
  await page.goto("/dashboard/calendar");
  const trigger = page.getByRole("navigation", { name: "탭", exact: true })
    .getByRole("button", { name: "일정 추가", exact: true });
  await trigger.focus();
  await trigger.press("Enter");

  const sheet = page.getByRole("dialog", { name: "새 일정", exact: true });
  const memo = sheet.getByLabel("메모", { exact: true });
  const submit = sheet.getByRole("button", { name: "일정 추가", exact: true });
  await expect(sheet).toBeFocused();
  await memo.evaluate((element) => element.focus({ preventScroll: true }));
  const viewportHeight = 430;
  const offsetTop = 40;
  await resizeVisualViewport(page, viewportHeight, offsetTop);

  await expect(memo).toBeFocused();
  await expect.poll(async () => {
    const [dialog, fieldVisible, button] = await Promise.all([
      sheet.boundingBox(),
      memo.evaluate((element) => {
        const body = element.closest("form")!.parentElement!.getBoundingClientRect();
        const field = element.getBoundingClientRect();
        return field.top >= body.top && field.bottom <= body.bottom;
      }),
      submit.boundingBox(),
    ]);
    return Boolean(dialog && fieldVisible && button
      && dialog.y >= offsetTop - 1
      && dialog.y + dialog.height <= offsetTop + viewportHeight + 1
      && button.y + button.height <= offsetTop + viewportHeight + 1);
  }).toBe(true);

  await resizeVisualViewport(page, 844);
  await expect(sheet).not.toHaveAttribute("data-keyboard", "");
  await memo.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("확대 제스처만으로 시트가 키보드 높이만큼 줄어들지 않는다", async ({ page }) => {
  await page.goto("/dashboard/calendar");
  await page.getByRole("navigation", { name: "탭", exact: true })
    .getByRole("button", { name: "일정 추가", exact: true }).tap();
  const sheet = page.getByRole("dialog", { name: "새 일정", exact: true });
  await expect(sheet).toBeFocused();
  const before = await sheet.boundingBox();
  await resizeVisualViewport(page, 440, 0, 2);
  await expect(sheet).not.toHaveAttribute("data-keyboard", "");
  await expect.poll(async () => (await sheet.boundingBox())?.height).toBe(before?.height);
});
