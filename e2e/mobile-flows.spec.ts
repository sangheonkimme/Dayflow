import { test, expect } from "playwright/test";

test.use({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  timezoneId: "Asia/Seoul",
});

test("저장한 날짜로 이동하고 일정의 날짜와 시간을 다시 열어 확인할 수 있다", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-31T09:30:00+09:00"));
  await page.goto("/dashboard/calendar");
  const tabs = page.getByRole("navigation", { name: "탭", exact: true });
  await tabs.getByRole("button", { name: "일정 추가", exact: true }).tap();

  const name = "모바일 일정 저장 확인";
  const create = page.getByRole("dialog", { name: "새 일정", exact: true });
  await create.getByLabel("빠르게 적기", { exact: true }).fill(`내일 23:30 ${name}`);
  await create.getByRole("button", { name: "채우기", exact: true }).tap();
  await expect(create.getByLabel("날짜", { exact: true })).toHaveValue("2027-01-01");
  await create.getByRole("button", { name: "일정 추가", exact: true }).tap();
  await expect(create).toBeHidden();

  const row = page.getByRole("button", { name: new RegExp(name) });
  await row.tap();
  const edit = page.getByRole("dialog", { name: "일정 수정", exact: true });
  const date = edit.getByLabel("날짜", { exact: true });
  const start = edit.getByLabel("시작", { exact: true });
  const end = edit.getByLabel("끝", { exact: true });
  const save = edit.getByRole("button", { name: "저장", exact: true });

  await expect(start).toHaveValue("23:30");
  await expect(end).toHaveValue("");
  await date.fill("2027-01-02");
  await start.fill("");
  await end.fill("17:30");
  await save.tap();
  await expect(edit.getByText("시작 시간을 적어 주세요", { exact: true })).toBeVisible();
  await expect(end).toHaveValue("17:30");
  await start.fill("16:00");
  await save.tap();
  await expect(edit).toBeHidden();

  await row.tap();
  await expect(date).toHaveValue("2027-01-02");
  await expect(start).toHaveValue("16:00");
  await expect(end).toHaveValue("17:30");
});

test("모바일에서 자세히 입력한 거래를 다시 열고 수정할 수 있다", async ({ page }) => {
  await page.goto("/dashboard/txns");
  const name = "모바일 저장 검증 커피";
  const ledger = page.getByRole("region", { name: "내역", exact: true });
  const tabs = page.getByRole("navigation", { name: "탭", exact: true });
  await tabs.getByRole("button", { name: "거래 기록하기", exact: true }).tap();
  const quick = page.getByRole("dialog", { name: "빠른 기록", exact: true });
  await quick.getByLabel("한 줄 기록", { exact: true }).fill(`${name} 4800`);
  await quick.getByRole("button", { name: "자세히 입력", exact: true }).tap();

  const details = page.getByRole("dialog", { name: "자세히 입력", exact: true });
  await expect(details.getByLabel("내용", { exact: true })).toHaveValue(name);
  await expect(details.getByLabel("금액", { exact: true })).toHaveValue("4,800");
  await details.getByLabel("메모", { exact: true }).fill("영수증 확인");
  await details.getByRole("button", { name: "저장", exact: true }).tap();
  await expect(details).toBeHidden();

  const row = ledger.getByRole("button", { name: new RegExp(name) });
  const edit = page.getByRole("dialog", { name: "거래 수정", exact: true });
  const amount = edit.getByLabel("금액", { exact: true });
  const note = edit.getByLabel("메모", { exact: true });
  await row.tap();
  await expect(amount).toHaveValue("4,800");
  await expect(note).toHaveValue("영수증 확인");
  await amount.fill("5200");
  await note.fill("");
  await edit.getByRole("button", { name: "저장", exact: true }).tap();
  await expect(edit).toBeHidden();

  await expect(row).toHaveCount(1);
  await row.tap();
  await expect(amount).toHaveValue("5,200");
  await expect(note).toHaveValue("");
});

test("모바일 빠른 기록에서 날짜를 검증하고 상세 입력에 넘긴다", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-01-01T00:30:00+09:00"));
  await page.goto("/dashboard/txns");
  await page.getByRole("button", { name: "거래 기록하기", exact: true }).tap();
  const quick = page.getByRole("dialog", { name: "빠른 기록", exact: true });
  const input = quick.getByLabel("한 줄 기록");
  await input.fill("2/30 커피 500");
  await expect(quick.getByRole("button", { name: "저장", exact: true })).toBeDisabled();
  await input.fill("커피 500 3월 2일");
  await expect(quick.getByText("2026-03-02")).toBeVisible();
  await quick.getByRole("button", { name: "자세히 입력" }).tap();
  await expect(page.getByRole("dialog", { name: "자세히 입력" }).locator('input[type="date"]')).toHaveValue("2026-03-02");
});

test("PC에서 할 일을 7개 넘게 적어도 모바일 홈에서 이어서 추가할 수 있다", async ({ page }) => {
  await page.goto("/dashboard");
  const todos = page.getByRole("region", { name: "오늘 할 일", exact: true });
  const add = todos.getByRole("textbox", { name: "새 할 일" });
  // 데모 데이터에는 이미 할 일이 7개 넘게 있다.
  await add.fill("모바일에서 추가한 할 일");
  await todos.getByRole("button", { name: "할 일 추가", exact: true }).tap();
  await expect(todos.getByText("모바일에서 추가한 할 일", { exact: true })).toBeVisible();
  await expect(add).toHaveValue("");
});
