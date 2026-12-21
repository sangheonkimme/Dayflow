import assert from "node:assert/strict";
import test from "node:test";
import { chartCategories, spendingChange } from "@/screens/mobile/tabs/ledgerSummary";

test("차트와 범례가 같은 다섯 항목으로 전체 지출을 반영한다", () => {
  const rows = ["기타", "식비", "교통", "주거", "쇼핑", "여가", "건강"]
    .map((cat, i) => ({ cat, amount: 7 - i }));
  const chart = chartCategories(rows);
  assert.equal(chart.length, 5);
  assert.equal(chart.reduce((total, row) => total + row.amount, 0), 28);
  assert.deepEqual(chart.filter((row) => row.cat === "기타"), [{ cat: "기타", amount: 10 }]);
});

test("지난달 같은 날까지 비교하고 미래 거래는 제외한다", () => {
  const rows = ["2025-12-02", "2025-12-03", "2026-01-01", "2026-01-02", "2026-01-03"]
    .map((date) => ({ date, id: date, label: "커피", type: "out" as const, amount: -500 }));
  assert.equal(spendingChange(rows, new Date(2026, 0, 2)), 100);
  assert.equal(spendingChange(rows, new Date(2026, 0, 1)), null);
});
