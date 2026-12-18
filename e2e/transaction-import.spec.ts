import { expect, test } from "playwright/test";

const statement = [
  "No.|거래일시|적요|기재내용|찾으신금액|맡기신금액|거래후 잔액|취급기관",
  "1|2025.02.12 11:14|모바일|농협가나다|850|0|0|지점",
  "2|2025.02.12 08:08|카드|테스트 주유|3,500|0|850|지점",
  "3|2025.02.12 08:08|카드|테스트 주유|3,500|0|850|지점",
  "4|2025.02.30 08:08|카드|잘못된 날짜|100|0|0|지점",
  "5|2025.02.11 10:00|모바일|농협나다라|1,000|0|0|지점",
].join("\n");

for (const mobile of [false, true]) {
  test(mobile ? "모바일 TXT 거래 파일 가져오기" : "PC 거래 붙여넣기와 미리보기", async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/dashboard/txns");
    const open = page.getByRole("button", { name: "거래 가져오기", exact: true });
    const dialog = page.getByRole("dialog", { name: "거래 가져오기" });
    const include = (line: number, choice: "포함" | "제외") =>
      dialog.getByRole("group", { name: `${line}행 포함 여부` }).getByRole("button", { name: choice });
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
    await expect(dialog.getByText("읽지 못한 1행이 있어요")).toBeVisible();

    // 이체 의심은 확인 구역에서 기본 제외. 포함하면 용도·상대·분류를 고칠 수 있다.
    await expect(include(2, "제외")).toHaveAttribute("aria-pressed", "true");
    await expect(dialog.getByLabel("2행 용도")).toHaveCount(0);
    await include(2, "포함").click();
    await expect(dialog.getByLabel("2행 받는 분")).toHaveValue("가나다");
    await expect(dialog.getByLabel("2행 용도")).toHaveValue("이체");
    const fields = await Promise.all(["용도", "받는 분", "분류"].map((name) =>
      dialog.getByLabel(`2행 ${name}`, { exact: true }).boundingBox()));
    const [label, party, category] = fields;
    if (!label || !party || !category) throw new Error("거래 미리보기 입력 칸이 보이지 않습니다.");
    expect(category.y).toBeCloseTo(party.y, 0);
    expect(category.x).toBeGreaterThanOrEqual(party.x + party.width);
    if (mobile) expect(party.y).toBeGreaterThan(label.y + label.height);
    else expect(party.x).toBeGreaterThanOrEqual(label.x + label.width);
    await dialog.getByLabel("2행 용도").fill("수도비");
    await expect(dialog.getByLabel("2행 분류")).toHaveValue("주거");
    await include(2, "제외").click();

    // 중복 의심은 먼저 나온 행을 함께 보여 준다.
    await expect(include(4, "제외")).toHaveAttribute("aria-pressed", "true");
    await expect(dialog.getByText("3행", { exact: true })).toBeVisible();

    // 종류마다 한 번에 포함하거나 제외한다.
    await dialog.getByRole("button", { name: "이체 2건 모두 포함" }).click();
    await expect(include(2, "포함")).toHaveAttribute("aria-pressed", "true");
    await expect(include(6, "포함")).toHaveAttribute("aria-pressed", "true");
    await dialog.getByRole("button", { name: "이체 2건 모두 제외" }).click();
    await expect(include(6, "제외")).toHaveAttribute("aria-pressed", "true");

    // 달마다 한 번에 빼고 넣는다.
    const month = dialog.getByLabel("2025년 2월 전체 선택");
    await expect(month).toBeChecked();
    await month.uncheck();
    await expect(dialog.getByLabel("3행 선택")).not.toBeChecked();
    await expect(dialog.getByRole("button", { name: "0건 가져오기" })).toBeDisabled();
    await month.check();

    // 나머지는 짧은 행으로 두고, 거래명과 분류를 그 자리에서 고친다.
    await expect(dialog.getByLabel("3행 선택")).toBeChecked();
    await expect(dialog.getByLabel("3행 거래명")).toHaveCount(0);
    await expect(dialog.getByLabel("3행 분류")).toHaveValue("유류비");
    const name3 = dialog.getByLabel("3행 거래명");
    await dialog.getByRole("button", { name: "테스트 주유, 거래명 고치기" }).click();
    await expect(name3).toBeFocused();
    // Esc 는 고치던 값만 버리고 창은 닫지 않는다.
    await name3.fill("버릴 이름");
    await name3.press("Escape");
    await expect(dialog.getByRole("button", { name: "테스트 주유, 거래명 고치기" })).toBeFocused();
    await dialog.getByRole("button", { name: "테스트 주유, 거래명 고치기" }).click();
    await name3.fill("");
    await name3.blur();
    const blocked = dialog.getByRole("button", { name: "거래명이 빈 1건을 채워 주세요" });
    await expect(dialog.getByRole("button", { name: "1건 가져오기" })).toBeDisabled();
    await blocked.click();
    await expect(name3).toBeFocused();
    await name3.fill("수정한 주유비");
    await name3.press("Enter");
    await expect(dialog.getByRole("button", { name: "수정한 주유비, 거래명 고치기" })).toBeFocused();
    await dialog.getByLabel("3행 분류").selectOption("기타");

    // 고친 내용이 있으면 닫기 전에 묻는다.
    await dialog.getByRole("button", { name: "가져오기 닫기" }).click();
    await expect(dialog.getByRole("alert").filter({ hasText: "고친 내용이 사라져요" })).toBeVisible();
    await dialog.getByRole("button", { name: "계속 고치기" }).click();
    await expect(dialog.getByRole("button", { name: "수정한 주유비, 거래명 고치기" })).toBeVisible();
    await expect(dialog.getByLabel("3행 분류")).toHaveValue("기타");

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
    await expect(dialog.getByText("이미 저장된 거래").first()).toBeVisible();
    await expect(dialog.getByRole("button", { name: "0건 가져오기" })).toBeDisabled();
  });
}
