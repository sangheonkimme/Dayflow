import assert from "node:assert/strict";
import test from "node:test";
import {
  daysUntilBilling,
  formatBillingRule,
  nextBillingDate,
} from "@/data/subscriptions";
import { toDomain, toNextBillingAt, toRow } from "@/data/source/mappers/subscriptions";
import { toLocalYmd } from "@/lib/date";

test("monthly billing includes today and skips months without the selected day", () => {
  const monthly = { cycle: "월", day: 31 } as const;
  const sameDay = new Date(2026, 0, 31, 22, 30);
  assert.equal(daysUntilBilling(monthly, sameDay), 0);
  assert.deepEqual(nextBillingDate(monthly, sameDay), new Date(2026, 0, 31));

  const february = new Date(2026, 1, 28);
  const next = nextBillingDate(monthly, february);
  assert.ok(next);
  assert.equal(toLocalYmd(next), "2026-03-31");
  assert.equal(daysUntilBilling(monthly, february), 31);
  assert.equal(toLocalYmd(next), toNextBillingAt(monthly, february));

  assert.equal(daysUntilBilling({ cycle: "월", day: 30 }, new Date(2026, 11, 31)), 30);
});

test("annual billing uses the selected month and clamps leap day in non-leap years", () => {
  const annual = { cycle: "년", day: 29, next: "02.29" } as const;
  const nonLeapDay = new Date(2027, 1, 28, 14);
  assert.equal(daysUntilBilling(annual, nonLeapDay), 0);
  const nonLeapDate = nextBillingDate(annual, nonLeapDay);
  assert.ok(nonLeapDate);
  assert.equal(toLocalYmd(nonLeapDate), toNextBillingAt(annual, nonLeapDay));

  const after = new Date(2027, 2, 1);
  const leapDate = nextBillingDate(annual, after);
  assert.ok(leapDate);
  assert.equal(toLocalYmd(leapDate), "2028-02-29");
  assert.equal(toLocalYmd(leapDate), toNextBillingAt(annual, after));
});

test("legacy billing labels can supply a day, while an explicit day takes precedence", () => {
  const today = new Date(2026, 11, 15);
  const legacy = { cycle: "년", next: "12.16" } as const;
  assert.equal(daysUntilBilling(legacy, today), 1);
  assert.equal(toNextBillingAt(legacy, today), "2026-12-16");
  assert.equal(formatBillingRule(legacy), "매년 12월 16일");
  assert.equal(daysUntilBilling({ ...legacy, day: 17 }, today), 2);
  assert.equal(daysUntilBilling({ cycle: "월", next: "3.16" }, today), 1);
});

test("an incomplete or invalid billing rule does not produce a date", () => {
  const today = new Date(2026, 11, 15);
  assert.equal(daysUntilBilling({ cycle: "월" }, today), null);
  assert.equal(daysUntilBilling({ cycle: "월", day: 32 }, today), null);
  assert.equal(daysUntilBilling({ cycle: "년", day: 15 }, today), null);
  assert.equal(daysUntilBilling({ cycle: "년", next: "13.15" }, today), null);
  assert.equal(daysUntilBilling({ cycle: "년", next: "12.00" }, today), null);
  assert.equal(nextBillingDate({ cycle: "월", day: 15 }, new Date(NaN)), null);
});

test("평년 결제일을 저장한 뒤에도 선택한 2월 29일로 윤년 결제일을 계산한다", () => {
  const input = { name: "연간", cycle: "년", next: "02.29", day: 29 } as const;
  const row = toRow(input, { userId: "user" }, new Date(2027, 0, 1));
  assert.equal(row.next_billing_at, "2027-02-28");
  assert.equal(row.billing_day, 29);
  const saved = {
    id: "test", active: true, created_at: "2027-01-01", category_id: null, account_id: null,
    billing_day: null, ...row,
  };
  const restored = toDomain(saved);
  assert.equal(restored.next, "02.29");
  assert.equal(toNextBillingAt(restored, new Date(2027, 2, 1)), "2028-02-29");
  assert.equal(toDomain({ ...saved, billing_day: null }).next, "02.28");
  assert.equal(toRow({ ...restored, cycle: "월" }, { userId: "user" }).billing_day, null);
});
