import { expect, test } from "playwright/test";

test("금액 오류를 알리고 입력과 오류 문구를 연결한다", async ({ page }) => {
  await page.goto("/dashboard/txns");
  await page.getByRole("button", { name: "기록 추가", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "거래", exact: true });
  await dialog.getByRole("button", { name: "자세히 입력", exact: true }).click();
  await dialog.getByRole("button", { name: "추가하기", exact: true }).click();
  const error = dialog.getByRole("alert").filter({ hasText: "금액을 적어 주세요." });
  const amount = dialog.getByLabel("금액", { exact: true });

  await expect(error).toBeVisible();
  await expect(amount).toHaveAttribute("aria-invalid", "true");
  await expect(amount).toHaveAccessibleDescription("금액을 적어 주세요.");
});

test("좁은 버튼에서 확대된 라벨을 여러 줄로 표시한다", async ({ page }) => {
  await page.goto("/dashboard/txns");
  const add = page.getByRole("button", { name: "기록 추가", exact: true });
  const height = await add.evaluate((button) => {
    button.style.width = "72px";
    button.style.fontSize = "24px";
    return button.getBoundingClientRect().height;
  });

  expect(height).toBeGreaterThan(44);
});
