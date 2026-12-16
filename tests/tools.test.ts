import assert from "node:assert/strict";
import test from "node:test";
import { PDFDocument, PageSizes } from "pdf-lib";
import { buildPdf, pageSizeFor } from "../src/screens/tools/pdf";
import { calcLoan } from "../src/screens/loan/calculator";

test("PDF 내보내기는 원본 크기와 페이지 순서를 보존한다", async () => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
  const file = new File([png], "pixel.png", { type: "image/png" });
  const first = { file, id: "1", url: "", w: 320, h: 180 };
  const second = { ...first, id: "2", w: 180, h: 320 };
  const pdf = await buildPdf([first, second], "or", "portrait");
  const doc = await PDFDocument.load(await pdf.arrayBuffer());
  assert.deepEqual(doc.getPages().map((page) => page.getSize()), [
    { width: 320, height: 180 }, { width: 180, height: 320 },
  ]);
  assert.deepEqual(pageSizeFor("a4", "landscape", first), [...PageSizes.A4].reverse());
});

test("만기일시 한 회차에서 월 이자와 원금 포함 납입액을 구분한다", () => {
  const result = calcLoan({ principal: 120000, annualRate: 10, months: 1, graceMonths: 0, type: "balloon" });
  assert.equal(result.fixedPay, 1000);
  assert.equal(result.totalPay, 121000);
});

test("극소 금리와 거치기간에서도 균등 납입액이 유한하고 원금이 보존된다", () => {
  for (const annualRate of [0, 1e-16, 3.5, 30]) {
    const result = calcLoan({ principal: 120000, annualRate, months: 12, graceMonths: 2, type: "equal-payment" });
    assert.ok(Number.isFinite(result.fixedPay));
    if (annualRate < 1e-10) assert.equal(result.fixedPay, 12000);
    assert.equal(result.totalPay - result.totalInterest, 120000);
    assert.equal(result.schedule.at(-1)?.balance, 0);
  }
});
