import { expect, test } from "playwright/test";

const routes = ["", "/txns", "/calendar", "/memo", "/subs", "/settings"];
const sizes = [
  [1440, 960], [1120, 900], [1024, 768], [790, 900], [390, 844], [320, 640],
] as const;

test.use({ contextOptions: { reducedMotion: "reduce" } });

for (const theme of ["light", "dark"]) {
  for (const route of routes) {
    test(`${theme} /dashboard${route} 화면 폭과 테마`, async ({ page }, info) => {
      const dark = theme === "dark";
      if (dark) {
        await page.goto("/dashboard");
        await page.getByRole("button", { name: "다크 모드로 바꾸기" }).click();
        await expect(page.locator("body")).toHaveClass(/\bdark\b/);
      }
      await page.goto(`/dashboard${route}`);
      const main = page.getByRole("main");
      const tabs = page.getByRole("navigation", { name: "탭", exact: true });
      await expect(main.getByRole("heading", { level: 1 }).first()).toBeVisible();
      if (route === "/memo") await expect(main.getByLabel("메모 제목")).toBeVisible();

      for (const [width, height] of sizes) {
        await test.step(`${width} × ${height}`, async () => {
          await page.setViewportSize({ width, height });
          await expect(tabs).toBeVisible({ visible: width <= 768 });
          await expect(main).toBeVisible();
          await expect.poll(() => page.evaluate(() => document.body.classList.contains("dark"))).toBe(dark);
          await page.evaluate(() => document.fonts.ready.then(() => undefined));
          const overflow = await main.evaluate((element) =>
            [document.documentElement, element].map((node) => node.scrollWidth - node.clientWidth),
          );
          expect.soft(Math.max(...overflow), "문서와 본문의 가로 넘침(px)").toBeLessThanOrEqual(1);
          if (width <= 768) {
            const bar = await tabs.boundingBox();
            const body = await main.boundingBox();
            if (!bar || !body) throw new Error("본문 또는 하단 탭이 표시되지 않아요.");
            expect.soft(body.y + body.height).toBeLessThanOrEqual(bar.y + 1);
            expect.soft(bar.y + bar.height).toBeLessThanOrEqual(height + 1);
          }
          if (process.env.DAYFLOW_CAPTURE_UI === "1") {
            await page.screenshot({
              path: info.outputPath(`${route.slice(1) || "home"}-${theme}-${width}.png`),
              animations: "disabled",
              fullPage: true,
            });
          }
        });
      }
    });
  }
}
