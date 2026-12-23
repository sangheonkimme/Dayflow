import test from "node:test";
import assert from "node:assert/strict";
import { monthlyReport } from "@/lib/monthly-report";
import { categoryHistory } from "@/lib/category-history";
import { parseQuickTxn } from "@/lib/txn-parse";
import { reviewStatement } from "@/lib/transaction-import";
import type { Txn } from "@/types";

const now = new Date(2026, 0, 2);
const row: Txn = { id: 1, type: "out", label: "ABC 커피", date: "2026-01-02", amount: -500, cat: "구독" };

test("연초에 같은 기간만 비교하고 미래 내역을 빼며 같은 날 지출을 묶는다", () => {
  const rows = [row, { ...row, cat: "식비" }, { ...row, date: "2025-12-01", amount: -400 },
    { ...row, date: "2025-12-03" }, { ...row, date: "2026-01-03" }];
  assert.deepEqual(monthlyReport(rows, "2026-01", now), {
    expense: 1000, elapsed: 2, noSpend: 1, increase: { cat: "식비", amount: 500 },
    comparison: [
      { cat: "식비", current: 500, previous: 0, delta: 500 },
      { cat: "구독", current: 500, previous: 400, delta: 100 },
    ], potential: 0,
    delta: 600, subscriptionPct: 50, projectedNet: -15500, partial: true,
  });
  assert.equal(monthlyReport(rows, "2026-02", now), null);
  assert.equal(monthlyReport([], "2026-01", now), null);
  assert.equal(monthlyReport(rows, "2025-12", now)?.noSpend, 29);
});

test("거래명과 방향별 분류를 학습하되 직접 쓴 분류와 충돌한 이력을 우선 처리한다", () => {
  const lookup = categoryHistory([row]);
  assert.equal(parseQuickTxn("어제 abc 커피 800", "out", now, lookup).cat, "구독");
  assert.equal(parseQuickTxn("abc 커피 800 식비", "out", now, lookup).cat, "식비");
  assert.equal(lookup("in", row.label), undefined);
  assert.equal(categoryHistory([row, { ...row, cat: "교통" }])("out", row.label), undefined);
  const text = "거래일자,적요,출금금액,입금금액\n2026-01-01,ABC 커피,500,0";
  assert.equal(reviewStatement(text, [row]).rows[0].txn.cat, "구독");
});
