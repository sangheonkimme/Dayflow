import test from "node:test";
import assert from "node:assert/strict";
import { annualTotals, dueDate, firstMonth, postDemoRules, spendingByCategory, type LedgerRule } from "@/lib/ledger-rules";
import type { Txn } from "@/types";

const rule: LedgerRule = { id: "x", kind: "out", category: "주거", label: "월세", amount: 90000, billing_day: 31, next_month: "2024-01-01" };
const row: Txn = { id: 1, date: "2024-01-31", type: "out", amount: -90000, cat: "주거", label: "월세" };

test("말일 보정, 연말 이월, 등록일 이전 거래 제외", () => {
  assert.equal(dueDate("2024-02", 31), "2024-02-29");
  assert.equal(dueDate("2025-02", 31), "2025-02-28");
  assert.equal(firstMonth("2026-12-30", 1), "2027-01-01");
  assert.equal(firstMonth("2026-12-31", 31), "2026-12-01");
});
test("밀린 거래는 중복 없이 한 번만 기록하고 삭제를 유지한다", () => {
  const { posted, updated } = postDemoRules([rule], [row], "2024-04-01");
  assert.deepEqual(posted.map((t) => t.date), ["2024-02-29", "2024-03-31"]);
  assert.equal(updated[0].next_month, "2024-04-01");
  assert.deepEqual(postDemoRules(updated, [], "2024-04-02").posted, []);
});
test("예산은 분류별 지출만 반영하고 연간 분석은 오늘 이후를 제외한다", () => {
  const rows = [row, { ...row, type: "in" as const, amount: 100000 }, { ...row, date: "2024-03-01" }, { ...row, date: "2023-01-01" }];
  assert.equal(spendingByCategory(rows, "2024-01").get("주거"), 90000);
  const result = annualTotals(rows, 2024, "2024-02-01");
  assert.equal(result.net, 10000);
  assert.equal(result.months[0].income, 100000);
  assert.equal(result.months[2].expense, 0);
});
