import assert from "node:assert/strict";
import test from "node:test";
import { categoryShare, currentMonthSummary } from "@/data/transactions";
import { formatDateTimeShort, formatDateWithDow, getRelativeDateLabel, toLocalYmd } from "@/lib/date";
import { expandEvents } from "@/lib/event-occurrences";
import type { CalendarEvent, Txn } from "@/types";

function inTimeZone(timezone: string, run: () => void) {
  const previous = process.env.TZ;
  process.env.TZ = timezone;
  try {
    run();
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
}

test("날짜 문자열은 서쪽 시간대에서도 현지 달력 날짜로 표시된다", () => {
  inTimeZone("America/Los_Angeles", () => {
    const today = new Date(2026, 0, 1, 12);
    assert.equal(formatDateWithDow("2026-01-01"), "01.01 (목)");
    assert.equal(formatDateTimeShort("2026-01-01"), "1월 1일 00:00");
    assert.equal(getRelativeDateLabel("2026-01-01", today), "오늘");
    assert.equal(getRelativeDateLabel("2025-12-31", today), "어제");
    assert.equal(formatDateWithDow("2026-01-01T00:00:00Z"), "12.31 (수)");
    assert.equal(toLocalYmd(new Date("0099-01-01T00:00:00")), "0099-01-01");
  });
});

test("자정에 일광 절약 시간이 시작돼도 반복 일정의 조회 끝 날짜를 포함한다", () => {
  inTimeZone("America/Havana", () => {
    const daily: CalendarEvent = { id: "daily", title: "운동", date: "2026-03-08", repeat: "매일" };
    const weekly: CalendarEvent = { ...daily, id: "weekly", repeat: "매주" };
    assert.deepEqual(expandEvents([daily], "2026-03-07", "2026-03-09").map(({ date }) => date), [
      "2026-03-08", "2026-03-09",
    ]);
    assert.deepEqual(expandEvents([weekly], "2026-03-07", "2026-03-15").map(({ date }) => date), [
      "2026-03-08", "2026-03-15",
    ]);
  });
});

test("매월 31일 일정은 연도 전환 후에도 31일이 없는 달을 건너뛴다", () => {
  const event: CalendarEvent = { id: "monthly", title: "정산", date: "2025-12-31", repeat: "매월" };
  assert.deepEqual(expandEvents([event], "2025-12-31", "2026-03-31").map(({ date }) => date), [
    "2025-12-31", "2026-01-31", "2026-03-31",
  ]);
});

test("월별 예산 집계는 지정한 기준 월과 임의의 분류명을 그대로 사용한다", () => {
  const transactions: Txn[] = [
    { id: 1, type: "out", amount: -1000, date: "2025-12-31", label: "이전 달" },
    { id: 2, type: "out", amount: -3000, date: "2026-01-01", cat: "constructor", label: "지출" },
    { id: 3, type: "out", amount: -1000, date: "2026-01-31", cat: "__proto__", label: "지출" },
    { id: 4, type: "in", amount: 9000, date: "2026-01-01", label: "월급" },
    { id: 5, type: "out", amount: -1000, date: "2026-02-01", label: "다음 달" },
  ];
  const january = new Date(2026, 0, 15);
  assert.deepEqual(currentMonthSummary(transactions, january), {
    key: "2026-01", income: 9000, expense: 4000, net: 5000,
  });
  assert.deepEqual(categoryShare(transactions, "expense", january), [
    { cat: "constructor", amount: 3000, pct: 75 },
    { cat: "__proto__", amount: 1000, pct: 25 },
  ]);
});
