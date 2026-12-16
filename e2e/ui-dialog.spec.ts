import { expect, test } from "playwright/test";

test("모달의 역방향 Tab은 숨겨진 컨트롤을 건너뛴다", async ({ page }) => {
  await page.goto("/dashboard/txns");
  await page.getByRole("button", { name: "기록 추가", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "거래", exact: true });
  await dialog.getByRole("textbox", { name: "한 줄 기록" }).fill("테스트 커피 4500");
  await dialog.evaluate((container) => {
    const hidden = document.createElement("button");
    hidden.style.visibility = "hidden";
    hidden.textContent = "숨겨진 버튼";
    container.append(hidden);
  });

  await dialog.getByRole("button", { name: "닫기", exact: true }).focus();
  await page.keyboard.press("Shift+Tab");
  await expect(dialog.getByRole("button", { name: "저장", exact: true })).toBeFocused();
});

test("거래 삭제 확인은 취소 버튼에 포커스하고 취소하면 삭제 버튼으로 돌려준다", async ({ page }) => {
  await page.goto("/dashboard/txns");
  await page.getByRole("button", { name: "기록 추가", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "거래", exact: true });
  await dialog.getByRole("textbox", { name: "한 줄 기록" }).fill("포커스 검증 4500");
  await dialog.getByRole("button", { name: "저장", exact: true }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: "포커스 검증", exact: true }).click();
  await page.getByRole("complementary", { name: "선택한 거래" })
    .getByRole("button", { name: "수정", exact: true }).click();
  const remove = dialog.getByRole("button", { name: "삭제", exact: true });
  await remove.press("Enter");

  const confirm = dialog.getByRole("group", { name: "정말 삭제할까요?" });
  const cancel = confirm.getByRole("button", { name: "아니요", exact: true });
  await expect(cancel).toBeFocused();
  await cancel.press("Enter");
  await expect(remove).toBeFocused();
});
