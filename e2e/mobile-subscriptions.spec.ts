import { expect, test } from "playwright/test";

test.use({
  viewport: { width: 360, height: 800 },
  isMobile: true,
  hasTouch: true,
});

test("큰 금액은 입력한 값을 유지하고 마지막 구독이 이동한 분류는 전체 목록으로 돌아간다", async ({ page }) => {
  await page.goto("/dashboard/subs");
  await page.getByRole("main").getByRole("button", { name: "구독 추가", exact: true }).tap();

  const create = page.getByRole("dialog", { name: "새 구독", exact: true });
  const price = create.getByLabel("한 달 결제 금액", { exact: true });
  await create.getByLabel("서비스 이름", { exact: true }).fill("모바일 입력 검증");
  await price.fill("1000000000000");
  await create.getByRole("button", { name: "구독 추가", exact: true }).tap();
  await expect(create.getByText("금액은 12자리까지 입력할 수 있어요.")).toBeVisible();
  await expect(price).toHaveValue("1000000000000");

  await price.fill("12300");
  await create.getByRole("button", { name: "구독 추가", exact: true }).tap();
  await expect(create).toBeHidden();
  const list = page.getByRole("region", { name: "전체 구독", exact: true });
  await expect(list.getByRole("button", { name: /모바일 입력 검증/ })).toBeVisible();

  const filters = list.getByRole("group", { name: "분류" });
  await filters.getByRole("button", { name: "독서", exact: true }).tap();
  await list.getByRole("button", { name: /교보문고 sam/ }).tap();
  const edit = page.getByRole("dialog", { name: "구독 수정", exact: true });
  await edit.getByRole("group", { name: "분류", exact: true })
    .getByRole("button", { name: "건강", exact: true }).tap();
  await edit.getByRole("button", { name: "저장", exact: true }).tap();
  await expect(edit).toBeHidden();
  await expect(filters.getByRole("button", { name: "전체", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(list.getByRole("button", { name: /교보문고 sam.*건강/ })).toBeVisible();
});

test("모바일 연간 결제일은 2월 29일까지 선택할 수 있다", async ({ page }) => {
  await page.goto("/dashboard/subs");
  await page.getByRole("main").getByRole("button", { name: "구독 추가", exact: true }).tap();
  const dialog = page.getByRole("dialog", { name: "새 구독", exact: true });
  await dialog.getByRole("button", { name: "매년", exact: true }).tap();
  await dialog.getByRole("radio", { name: "2월", exact: true }).tap();
  await dialog.getByRole("radio", { name: "29일", exact: true }).tap();
  await expect(dialog.getByRole("radio", { name: "30일", exact: true })).toHaveCount(0);
  await expect(dialog.getByText("평년에는 2월 28일, 윤년에는 2월 29일로 계산해요.")).toBeVisible();
});
