import assert from "node:assert/strict";
import test from "node:test";
import { computeHomeBudget } from "@/lib/home-budget";
import { frequentRecords } from "@/lib/txn-parse";
import type { Subscription, Txn } from "@/types";

const now = new Date(2026, 11, 21);
const salary: Txn = { id: 1, label: "급여", date: "2026-12-01", type: "in", amount: 100000 };
const bill: Subscription = { id: 2, name: "뮤직", price: 4000, day: 21, cycle: "월", status: "active", cat: "음악" };
const spent: Txn = { id: 3, label: "뮤직", date: "2026-12-21", type: "out", amount: -4000 };

test("오늘부터 설정한 월급일 전날까지 활성 구독료만 차감한다", () => {
  const b = computeHomeBudget([salary, { ...salary, id: 5, date: "2026-12-25" }], [
    bill, { ...bill, status: "paused" }, { ...bill, day: 25 },
    { ...bill, cycle: "년", price: 12000, next: "12.23", day: 23 },
  ], now, 25);
  assert.equal(b.remaining, 100000);
  assert.equal(b.reserved, 16000);
  assert.equal(b.perDay, 21000);
});

test("같은 날 기록한 결제는 한 건만 짝짓고 예정액이 예산을 넘으면 0원이다", () => {
  const b = computeHomeBudget([salary, spent], [bill, { ...bill, id: 4 }], now, 25);
  assert.equal(b.reserved, 4000);
  assert.equal(b.perDay, 23000);
  assert.equal(computeHomeBudget([salary], [{ ...bill, price: 110000 }], now, 25).perDay, 0);
});

test("월을 넘기는 급여 주기에는 다음 달 예정 구독도 포함한다", () => {
  const b = computeHomeBudget([salary], [{ ...bill, day: 2 }], now, 1);
  assert.equal(b.reserved, 0);
  assert.equal(computeHomeBudget([salary], [{ ...bill, day: 1 }], now, 2).reserved, 4000);
});

test("자주 쓰는 기록에는 미래 거래를 빼고 같은 날 마지막 금액을 제안한다", () => {
  const rows = [spent, { ...spent, time: "11:30", amount: -5000 }, { ...spent, date: "2026-12-22", amount: -8000 }];
  assert.equal(frequentRecords(rows, "out", 4, now)[0].amount, 5000);
  assert.deepEqual(frequentRecords(rows.slice(1), "out", 4, now), []);
});
