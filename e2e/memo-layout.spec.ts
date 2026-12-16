import { expect, test } from "playwright/test";

test("메모 편집기는 중간 폭에서도 본문과 긴 태그의 삭제 버튼을 표시한다", async ({ page }) => {
  await page.goto("/dashboard/memo?id=2");
  const editor = page.getByRole("region", { name: "메모 편집", exact: true });
  await expect(editor.getByLabel("메모 제목")).toHaveValue("이번 분기 회고");
  const tag = "longtag".repeat(15);
  await editor.getByRole("button", { name: "태그", exact: true }).click();
  const input = editor.getByLabel("새 태그");
  await input.fill(tag);
  await input.press("Enter");
  const remove = editor.getByRole("button", { name: tag + " 태그 빼기" });
  await expect(remove).toBeVisible();
  for (const width of [1440, 1281, 1120, 1101, 1024, 790]) {
    await page.setViewportSize({ width, height: 900 });
    const rect = await editor.boundingBox();
    expect(rect?.width, String(width)).toBeGreaterThanOrEqual(440);
    expect(await remove.evaluate((button) => {
      const section = button.closest("section")!.getBoundingClientRect();
      const target = button.getBoundingClientRect();
      return target.left >= section.left && target.right <= section.right;
    }), String(width)).toBe(true);
  }
  await remove.click();
  await expect(remove).toHaveCount(0);
});
