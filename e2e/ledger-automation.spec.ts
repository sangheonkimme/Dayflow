import { expect, test } from "playwright/test";

for (const mobile of [false, true]) {
  test((mobile ? "모바일" : "PC") + " 자동 분류 저장과 정기결제 추천", async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 360, height: 800 });
    await page.clock.setFixedTime(new Date("2026-12-21T09:00:00+09:00"));
    await page.goto("/dashboard/txns");
    const tools = page.getByRole("region", { name: "거래 관리" });
    await tools.getByRole("button", { name: "자동 분류" }).click();
    await tools.getByLabel("상대방 또는 거래명").fill("추천영상");
    await tools.getByLabel("적용할 분류").selectOption("구독");
    await tools.getByText("규칙 추가").click();
    await expect(tools.getByText("추천영상 · 지출")).toBeVisible();
    await page.getByRole("button", { name: "거래 가져오기", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "거래 가져오기" });
    const statement = ["No.|거래일시|적요|기재내용|찾으신금액|맡기신금액|거래후 잔액|취급기관",
      ...[12,11,10].map((m, i) => [i+1, "2026." + m + ".08 10:11", "카드", "추천영상", 12345, 0, 0, "지점"].join("|"))].join("\n");
    await dialog.getByLabel("거래내역 붙여넣기").fill(statement);
    await dialog.getByRole("button", { name: "거래 분석하기" }).click();
    await expect(dialog.getByLabel("2행 분류")).toHaveValue("구독");
    await dialog.getByLabel("2행 분류").selectOption("여가");
    await dialog.getByText(/다음부터 여가로 분류/).click();
    await expect(dialog.getByText(/자동 분류 · 추천영상 → 여가/)).toBeVisible();
    await dialog.getByRole("button", { name: "3건 가져오기" }).click();
    await dialog.getByRole("button", { name: "내역 보기" }).click();
    await tools.locator("summary").filter({ hasText: "정기결제 후보" }).click();
    const candidate = tools.locator("details > div").filter({ hasText: "추천영상" });
    await expect(candidate).toContainText("2027-01-08");
    await candidate.getByText("등록 방법 선택").click();
    await candidate.getByText(mobile ? "구독 등록" : "반복 거래 등록").click();
    await expect(tools.getByText(/추천영상 .*등록했어요/)).toBeVisible();
    await expect(candidate).toHaveCount(0);
    expect(await tools.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  });
}
