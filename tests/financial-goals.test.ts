import assert from "node:assert/strict";
import test from "node:test";
import { savingsProgress } from "@/lib/savings";
import { homeLayout, moveWidget } from "@/lib/home-widgets";
import { monthlyReport } from "@/lib/monthly-report";
import type { Txn } from "@/types";

test("저축 목표는 이번 달을 포함해 올림하고 기한이나 초과 달성을 구분한다", () => {
  const goal = { name: "여행", target: 100000, saved: 20000, deadline: "2027-02-28" };
  assert.deepEqual(savingsProgress(goal, "2026-12-31"), { remaining: 80000, months: 3, percent: 20, monthly: 26667 });
  assert.equal(savingsProgress(goal, goal.deadline).monthly, 80000);
  assert.equal(savingsProgress(goal, "2027-03-01").monthly, null);
  assert.deepEqual(savingsProgress({ ...goal, saved: 120000 }, "2027-02-28"),
    { remaining: 0, months: 1, percent: 100, monthly: 0 });
});

test("플랫폼별 위젯 목록에서 중복과 잘못된 항목은 제거하고 빠진 항목을 복구한다", () => {
  const layout = homeLayout(true, { order: ["sticky", "sticky", "calendar"], hidden: ["budget", "board"] });
  assert.deepEqual(layout.hidden, ["budget"]);
  assert.equal(layout.order[0], "sticky");
  assert.equal(layout.order.length, 7);
  assert.equal(moveWidget(layout, "sticky", 1).order[1], "sticky");
  assert.equal(moveWidget(layout, "sticky", -1), layout);
  assert.equal(homeLayout(false, layout).order.includes("sticky"), false);
  assert.deepEqual(homeLayout(true, { ...layout, hidden: layout.order }).hidden, []);
});

test("절약 가능액에는 비교 가능한 선택 지출 증가분만 넣는다", () => {
  const row = (cat: string, amount: number, date = "2026-12-01"): Txn =>
    ({ id: cat + date, cat, date, type: "out", label: cat, amount: -amount });
  const report = monthlyReport([row("쇼핑", 8000), row("쇼핑", 5000, "2026-11-01"),
    row("쇼핑", 9000, "2026-11-20"), row("쇼핑", 5000, "2026-12-20"),
    row("카페", 7000), row("주거", 40000), row("주거", 10000, "2026-11-01"),
    row("여가", 1000), row("여가", 3000, "2026-11-01")], "2026-12", new Date(2026, 11, 10));
  assert.equal(report?.potential, 3000);
  assert.equal(report?.comparison[0].cat, "주거");
  assert.equal(report?.comparison.at(-1)?.delta, -2000);
});
