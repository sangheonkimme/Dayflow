import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import { expect, test, type Page } from "playwright/test";

async function image(page: Page, name: string, width: number, height: number) {
  const data = await page.evaluate(([w, h]) => {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    return canvas.toDataURL("image/png").split(",")[1];
  }, [width, height]);
  return { name, mimeType: "image/png", buffer: Buffer.from(data, "base64") };
}

test("연봉과 월급을 전환해도 연봉 원 단위가 보존된다", async ({ page }) => {
  await page.goto("/dashboard/salary");
  await page.getByLabel("연봉", { exact: true }).fill("50000001");
  await page.getByRole("button", { name: "월급", exact: true }).click();
  await expect(page.getByLabel("월급", { exact: true })).toHaveValue("4,166,667");
  await page.getByRole("button", { name: "연봉", exact: true }).click();
  await expect(page.getByLabel("연봉", { exact: true })).toHaveValue("50,000,001");
});

test("손상된 이미지 대신 새 파일을 선택해 잘라낸 결과를 다운로드한다", async ({ page }) => {
  await page.goto("/tools/crop");
  const picker = page.locator('input[type="file"]');
  await picker.setInputFiles({ name: "broken.png", mimeType: "image/png", buffer: Buffer.from("broken") });
  await expect(page.getByRole("alert").filter({ hasText: "이미지를 읽지 못했어요" })).toContainText("이미지를 읽지 못했어요");
  await page.getByRole("button", { name: "다른 이미지" }).click();
  await picker.setInputFiles(await image(page, "photo.png", 320, 180));
  const ready = page.getByRole("button", { name: "내보내기", exact: true });
  await expect(ready).toBeEnabled();
  const downloading = page.waitForEvent("download");
  await ready.click();
  const file = await downloading;
  expect(file.suggestedFilename()).toBe("photo_cropped.jpg");
  const bytes = await readFile(await file.path());
  expect(bytes.subarray(0, 2).toString("hex")).toBe("ffd8");
});

test("PDF 페이지 순서를 바꾸면 내려받은 파일에도 원본 크기와 순서가 반영된다", async ({ page }) => {
  await page.goto("/tools/pdf");
  await page.locator('input[type="file"]').setInputFiles([
    await image(page, "landscape.png", 320, 180),
    await image(page, "portrait.png", 180, 320),
  ]);
  await page.getByRole("button", { name: "2페이지 앞으로" }).click();
  await page.getByRole("button", { name: /^원본/ }).click();
  await page.getByLabel("파일명").fill("dayflow");
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "PDF 만들기" }).click();
  const file = await downloading;
  expect(file.suggestedFilename()).toBe("dayflow.pdf");
  const pdf = await PDFDocument.load(await readFile(await file.path()));
  expect(pdf.getPages().map((p) => p.getSize())).toEqual([
    { width: 180, height: 320 },
    { width: 320, height: 180 },
  ]);
});
