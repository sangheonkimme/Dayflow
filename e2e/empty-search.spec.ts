import { expect, test } from "playwright/test";

test("거래가 없으면 검색과 분류를 함께 초기화하고 검색창으로 돌아간다", async ({ page }) => {
  await page.goto("/dashboard/txns");
  const category = page.getByRole("combobox", { name: "분류", exact: true });
  await category.selectOption({ index: 1 });
  const search = page.getByRole("searchbox", { name: "거래 검색" });
  await search.fill("일치하지않는검색어-xyz");
  await page.getByRole("button", { name: "검색 및 필터 초기화" }).click();
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("");
  await expect(category).toHaveValue("all");
  await expect(page.getByRole("table")).toBeVisible();
});

test("메모 검색 결과가 없으면 검색을 지우고 기존 목록으로 돌아간다", async ({ page }) => {
  await page.goto("/dashboard/memo");
  const list = page.getByRole("region", { name: "메모 목록" });
  const search = list.getByRole("searchbox", { name: "메모 검색" });
  await search.fill("일치하지않는검색어-xyz");
  await list.getByRole("button", { name: "검색어 지우기" }).click();
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("");
  await expect(list.getByRole("list")).toBeVisible();
});
