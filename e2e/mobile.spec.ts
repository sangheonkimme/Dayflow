import { test, expect } from "playwright/test";

test.use({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  timezoneId: "Asia/Seoul",
});

test("모바일 탭과 메뉴는 새로고침과 브라우저 방문 기록에 맞춰 열린다", async ({ page }) => {
  await page.goto("/dashboard/calendar");
  const tabs = page.getByRole("navigation", { name: "탭", exact: true });
  const calendarTab = tabs.getByRole("button", { name: "캘린더", exact: true });
  await expect(calendarTab).toHaveAttribute("aria-current", "page");
  await page.reload();
  await expect(calendarTab).toHaveAttribute("aria-current", "page");

  await page.getByRole("button", { name: /^내 메뉴/ }).tap();
  await expect(page).toHaveURL(/\/dashboard\/calendar\?mobile=menu$/);
  await expect(page.getByRole("heading", { name: "내 메뉴", exact: true })).toBeVisible();

  await page.getByRole("button", { name: /테마 · 모양/ }).tap();
  await expect(page).toHaveURL(/\/dashboard\/settings\?tab=appearance$/);
  await expect(page.getByRole("heading", { name: "테마 · 모양", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "뒤로", exact: true }).tap();
  await expect(page).toHaveURL(/\/dashboard\/calendar\?mobile=menu$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/dashboard\/calendar$/);
  await expect(calendarTab).toHaveAttribute("aria-current", "page");
  await page.goForward();
  await expect(page.getByRole("heading", { name: "내 메뉴", exact: true })).toBeVisible();

  const ledgerTab = tabs.getByRole("button", { name: "거래", exact: true });
  await ledgerTab.tap();
  await expect(page).toHaveURL(/\/dashboard\/txns$/);
  await expect(ledgerTab).toHaveAttribute("aria-current", "page");
});

test("모바일 메모 링크로 열고 제목과 본문을 저장할 수 있다", async ({ page }) => {
  const seedTitle = "디자인 시스템 v2 — 컬러 토큰 정리";
  const newTitle = "모바일에서 고친 메모";
  const newBody = "목록으로 돌아가기 전에 바꾼 본문입니다.";

  await page.goto("/dashboard/memo?id=1");
  const memo = page.getByRole("dialog", { name: "메모 편집" });
  const title = memo.getByRole("textbox", { name: "메모 제목" });
  const body = memo.getByLabel("메모 본문");
  await expect(title).toHaveValue(seedTitle);
  await expect(body).toContainText("토큰 구조");
  await page.reload();
  await expect(title).toHaveValue(seedTitle);

  await memo.getByRole("button", { name: "뒤로", exact: true }).tap();
  await expect(page).toHaveURL(/\/dashboard\/memo$/);
  await page.getByRole("button", { name: /디자인 시스템 v2/ }).tap();
  await expect(page).toHaveURL(/\/dashboard\/memo\?id=1$/);
  await expect(title).toHaveValue(seedTitle);

  await title.fill(newTitle);
  await body.fill(newBody);
  await memo.getByRole("button", { name: "뒤로", exact: true }).tap();
  await expect(page).toHaveURL(/\/dashboard\/memo$/);
  await page.getByRole("button", { name: /모바일에서 고친 메모/ }).tap();
  await expect(title).toHaveValue(newTitle);
  await expect(body).toHaveText(newBody);
});

test("모바일 캘린더에서 23시대 일정을 종료 시간 없이 저장할 수 있다", async ({ page }) => {
  await page.goto("/dashboard/calendar");
  const tabs = page.getByRole("navigation", { name: "탭", exact: true });
  await tabs.getByRole("button", { name: "일정 추가", exact: true }).tap();
  const event = page.getByRole("dialog", { name: "새 일정" });
  await event.getByLabel("빠르게 적기").fill("오늘 23:30 모바일 야간 점검");
  await event.getByRole("button", { name: "채우기", exact: true }).tap();
  await expect(event.getByLabel("시작", { exact: true })).toHaveValue("23:30");
  await expect(event.getByLabel("끝", { exact: true })).toHaveValue("");
  await event.getByRole("button", { name: "일정 추가", exact: true }).tap();
  await expect(event).toBeHidden();
  await expect(page.getByRole("button", { name: /모바일 야간 점검/ })).toBeVisible();
});
