import { test, expect, type Page } from "playwright/test";

async function openGlobalSearch(page: Page, text: string) {
  await page.keyboard.press("Control+k");
  const search = page.getByRole("dialog", { name: "빠른 검색", exact: true });
  await search.getByRole("textbox", { name: "검색어 입력" }).fill(text);
  return search;
}

test("거래 모달을 Esc로 닫으면 모달을 연 버튼으로 포커스가 돌아간다", async ({ page }) => {
  await page.goto("/dashboard/txns");
  const opener = page.getByRole("button", { name: "기록 추가", exact: true });
  await opener.focus();
  await opener.press("Enter");

  const dialog = page.getByRole("dialog", { name: "거래", exact: true });
  await expect(dialog.getByRole("textbox", { name: "한 줄 기록" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test("거래를 저장한 뒤 전역 검색으로 같은 거래를 열어 수정한다", async ({ page }) => {
  const initialLabel = "브라우저 확인 커피";
  const editedLabel = "브라우저 확인 샌드위치";
  await page.goto("/dashboard/txns");

  await page.getByRole("button", { name: "기록 추가", exact: true }).click();
  const transaction = page.getByRole("dialog", { name: "거래", exact: true });
  await transaction.getByRole("textbox", { name: "한 줄 기록" }).fill(`${initialLabel} 4800`);
  await transaction.getByRole("button", { name: "저장", exact: true }).click();
  await expect(transaction).toBeHidden();

  const search = await openGlobalSearch(page, initialLabel);
  await search.getByRole("button", { name: new RegExp(initialLabel) }).click();
  await expect(transaction.getByRole("heading", { name: "기록 수정" })).toBeVisible();
  await expect(transaction.getByLabel("내용", { exact: true })).toHaveValue(initialLabel);
  await expect(transaction.getByLabel("금액", { exact: true })).toHaveValue("4,800");
  await transaction.getByLabel("내용", { exact: true }).fill(editedLabel);
  await transaction.getByLabel("금액", { exact: true }).fill("8300");
  await transaction.getByRole("button", { name: "저장하기", exact: true }).click();
  await expect(transaction).toBeHidden();

  const updatedSearch = await openGlobalSearch(page, initialLabel);
  await expect(updatedSearch.getByRole("status")).toHaveText("검색 결과가 없어요");
  await updatedSearch.getByRole("textbox", { name: "검색어 입력" }).fill(editedLabel);
  await updatedSearch.getByRole("button", { name: new RegExp(editedLabel) }).click();
  await expect(transaction.getByLabel("내용", { exact: true })).toHaveValue(editedLabel);
  await expect(transaction.getByLabel("금액", { exact: true })).toHaveValue("8,300");
});

test("새 메모 링크를 복사하고 전역 검색에서 해당 메모를 연다", async ({ page, context }) => {
  const title = "브라우저 확인 메모";
  await page.goto("/dashboard/memo?id=2");
  const memoTitle = page.getByRole("textbox", { name: "메모 제목", exact: true });
  await expect(memoTitle).toHaveValue("이번 분기 회고");

  await page.getByRole("button", { name: "새 메모", exact: true }).click();
  await expect(memoTitle).toHaveValue("제목 없는 메모");
  await memoTitle.fill(title);
  await memoTitle.press("Tab");
  const memoList = page.getByRole("region", { name: "메모 목록" });
  await expect(memoList.getByText(title, { exact: true })).toBeVisible();

  const memoUrl = new URL(page.url());
  expect(memoUrl.searchParams.get("id")).toMatch(/^\d+-[a-z0-9]+$/);
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: memoUrl.origin });
  await page.getByRole("button", { name: "이 메모 링크 복사", exact: true }).click();
  await expect(page.getByRole("button", { name: "링크를 복사했어요", exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(memoUrl.href);

  await page.getByRole("link", { name: "거래", exact: true }).click();
  await expect(page.getByRole("heading", { name: "거래", exact: true })).toBeVisible();
  const search = await openGlobalSearch(page, title);
  await search.getByRole("button", { name: new RegExp(title) }).click();
  await expect(page).toHaveURL(memoUrl.href);
  await expect(memoTitle).toHaveValue(title);
});

test("내 보드의 자주 쓰는 정보는 간격이 좁고 키보드 편집 후 같은 행으로 돌아간다", async ({ page }) => {
  await page.goto("/dashboard");
  const pins = page.getByRole("region", { name: "자주 쓰는 정보", exact: true });
  const rows = pins.getByRole("listitem");
  await expect(rows).toHaveCount(4);
  const row = rows.last();
  const text = row.getByRole("button", { name: "주차 자리 / B2 47번", exact: true });
  await expect(text).toBeVisible();
  expect(await row.evaluate((item) => item.getBoundingClientRect().height)).toBeLessThanOrEqual(32);
  await text.focus();
  await page.keyboard.press("Enter");
  const edit = row.getByRole("textbox", { name: "자주 쓰는 정보" });
  await edit.fill("취소할 내용");
  await edit.press("Escape");
  await expect(text).toBeFocused();
  await text.press("Enter");
  await edit.fill("주차 자리 / A3");
  await edit.press("Enter");
  await expect(row.getByRole("button", { name: "주차 자리 / A3", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(row.getByRole("button", { name: /복사$/ })).toBeFocused();
});

test("예산 아래에 내 보드가 보이고 최근 거래로 키보드 이동이 이어진다", async ({ page }) => {
  await page.goto("/dashboard");
  const main = page.getByRole("main");
  const budget = main.getByRole("heading", { name: /^\d+월 예산$/ });
  const board = main.getByRole("heading", { name: "내 보드", exact: true });
  const recent = main.getByRole("heading", { name: "최근 거래", exact: true });
  await expect(board).toBeVisible();

  for (const width of [1440, 1024]) {
    await page.setViewportSize({ width, height: 960 });
    const [first, second, third] = await Promise.all(
      [budget, board, recent].map((heading) => heading.evaluate((node) => node.getBoundingClientRect().top)),
    );
    expect(first).toBeLessThan(second);
    expect(second).toBeLessThan(third);
  }

  const pins = main.getByRole("region", { name: "자주 쓰는 정보", exact: true });
  await pins.getByRole("button", { name: /삭제$/ }).last().focus();
  await page.keyboard.press("Tab");
  await expect(main.getByRole("link", { name: "전체 거래", exact: true })).toBeFocused();
});

test("거래 분석에서 좁은 두 열과 한 열 모두 월별 금액을 확인한다", async ({ page }) => {
  await page.goto("/dashboard/txns");
  await page.getByRole("button", { name: "분석", exact: true }).click();
  const toggle = page.getByText("월별 금액 표로 보기", { exact: true });
  await toggle.focus();
  await toggle.press("Enter");
  const table = page.getByRole("table", { name: "월별 수입과 지출" });
  await expect(table.getByRole("rowheader")).toHaveCount(12);
  await expect(table.getByRole("cell")).toHaveCount(24);
  for (const width of [1120, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(table).toBeVisible();
    expect(await page.getByRole("main").evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
});

test("PC 구독 금액이 12자리를 넘으면 원래 입력을 유지한 채 제출을 막는다", async ({ page }) => {
  await page.goto("/dashboard/subs");
  await page.getByRole("button", { name: "구독 추가", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "구독", exact: true });
  await dialog.getByLabel("서비스 이름").fill("입력 검사");
  const amount = dialog.getByLabel("금액", { exact: true });
  const value = "900719925474099312345";
  await amount.fill(value);
  await dialog.getByRole("button", { name: "추가하기", exact: true }).click();
  await expect(amount).toHaveValue(value);
  await expect(amount).toHaveAccessibleDescription("금액은 12자리까지 입력할 수 있어요.");
  await amount.fill("12000");
  await expect(amount).toHaveValue("12,000");
  await expect(amount).not.toHaveAttribute("aria-invalid", "true");
});

test("연간 결제 월을 바꾸면 유효한 일만 표시하고 월간으로 돌아오면 31일을 복원한다", async ({ page }) => {
  await page.goto("/dashboard/subs");
  await page.getByRole("button", { name: "구독 추가", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "구독", exact: true });
  const day = dialog.getByRole("combobox", { name: "결제일", exact: true });
  await day.selectOption("31");
  await dialog.getByRole("button", { name: "매년", exact: true }).click();
  const month = dialog.getByRole("combobox", { name: "결제 월" });
  await month.selectOption("2");
  await expect(day.locator("option")).toHaveCount(29);
  await expect(day).toHaveValue("29");
  await month.selectOption("4");
  await expect(day).toHaveValue("30");
  await dialog.getByRole("button", { name: "매월", exact: true }).click();
  await expect(day).toHaveValue("31");
});

test("통합 검색에서 할 일을 고르면 홈의 해당 항목으로 이동한다", async ({ page }) => {
  await page.goto("/dashboard/txns");
  await expect(page.getByRole("button", { name: "기록 추가", exact: true })).toBeVisible();
  const search = await openGlobalSearch(page, "포모도로 1세션");
  await search.getByText("포모도로 1세션 — 카피 정리", { exact: true }).click();
  await expect(page).toHaveURL(/dashboard#todo-6$/);
  await expect(page.locator("#todo-6")).toBeInViewport();
});
