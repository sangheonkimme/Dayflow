import { expect, test } from "playwright/test";

const statement = [
  "No.|거래일시|적요|기재내용|찾으신금액|맡기신금액|거래후 잔액|취급기관",
  "1|2025.02.12 11:14|모바일|농협가나다|850|0|0|지점",
  "2|2025.02.12 08:08|카드|테스트 주유|3,500|0|850|지점",
  "3|2025.02.12 08:08|카드|테스트 주유|3,500|0|850|지점",
  "4|2025.02.30 08:08|카드|잘못된 날짜|100|0|0|지점",
].join("\n");

for (const mobile of [false, true]) {
  test(mobile ? "모바일 TXT 거래 파일 가져오기" : "PC 거래 붙여넣기와 미리보기", async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/dashboard/txns");
    const open = page.getByRole("button", { name: "거래 가져오기", exact: true });
    const dialog = page.getByRole("dialog", { name: "거래 가져오기" });
    async function analyze() {
      await open.click();
      if (mobile) {
        await dialog.locator('input[type=file]').setInputFiles({
          name: "우리은행.txt", mimeType: "text/plain", buffer: Buffer.from(statement),
        });
      } else {
        await dialog.getByLabel("거래내역 붙여넣기").fill(statement);
        await dialog.getByRole("button", { name: "거래 분석하기" }).click();
      }
      await expect(dialog.getByText("거래 미리보기")).toBeVisible();
    }
    await analyze();
    await expect(dialog.getByLabel("2행 선택")).not.toBeChecked();
    await dialog.getByRole("button", { name: "이체만 보기" }).click();
    await expect(dialog.getByLabel("2행 받는 분")).toHaveValue("가나다");
    await expect(dialog.getByLabel("2행 거래명")).toHaveValue("이체");
    const fields = await Promise.all(["거래명", "받는 분", "분류"].map((name) =>
      dialog.getByLabel(`2행 ${name}`).boundingBox()));
    const [label, party, category] = fields;
    if (!label || !party || !category) throw new Error("거래 미리보기 입력 칸이 보이지 않습니다.");
    expect(party.y).toBeCloseTo(label.y, 0);
    expect(category.y).toBeCloseTo(label.y, 0);
    expect(party.x).toBeGreaterThanOrEqual(label.x + label.width);
    expect(category.x).toBeGreaterThanOrEqual(party.x + party.width);
    await dialog.getByLabel("2행 거래명").fill("수도비");
    await expect(dialog.getByLabel("2행 분류")).toHaveValue("주거");
    await expect(dialog.getByLabel("3행 선택")).toHaveCount(0);
    await dialog.getByRole("button", { name: "모두 보기" }).click();
    await expect(dialog.getByLabel("2행 선택")).not.toBeChecked();
    await expect(dialog.getByLabel("4행 선택")).not.toBeChecked();
    await expect(dialog.getByText("오류 1건")).toBeVisible();
    await expect(dialog.getByLabel("3행 분류")).toHaveValue("유류비");
    await dialog.getByLabel("3행 거래명").fill("수정한 주유비");
    await dialog.getByLabel("3행 분류").selectOption("기타");
    await dialog.getByRole("button", { name: "1건 가져오기" }).click();
    await dialog.getByRole("button", { name: "가져오기 되돌리기" }).click();
    await dialog.getByRole("button", { name: "1건 삭제" }).click();
    await dialog.getByRole("button", { name: "닫기", exact: true }).click();
    await analyze();
    await expect(dialog.getByLabel("3행 선택")).toBeChecked();
    await dialog.getByRole("button", { name: "1건 가져오기" }).click();
    await dialog.getByRole("button", { name: "내역 보기" }).click();
    await expect(page.getByText("테스트 주유", { exact: true }).first()).toBeVisible();
    await analyze();
    await expect(dialog.getByRole("button", { name: "0건 가져오기" })).toBeDisabled();
  });
}
