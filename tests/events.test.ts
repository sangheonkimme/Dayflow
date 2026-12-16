import test from "node:test";
import assert from "node:assert/strict";
import { isValidYmd, toLocalYmd } from "@/lib/date";
import { eventTimeError, eventFormTimes, parseEvent } from "@/lib/event-parse";

test("날짜 입력은 빈 값과 자동 보정되는 날짜를 거부한다", () => {
  for (const value of ["", "2026-2-01", "2026-02-29", "2026-04-31", "0000-01-01"]) {
    assert.equal(isValidYmd(value), false);
  }
  assert.ok(isValidYmd("2028-02-29"));
});

test("한 줄 일정은 잘못된 월·일과 시각에 오류를 표시한다", () => {
  const today = new Date(2026, 0, 1);
  for (const input of ["2/30 회의", "13/01 영화", "25시 회의", "10:60 약속", "오후 15시 점심"]) {
    assert.ok(parseEvent(input, today).error, input);
  }
  const event = parseEvent("2/29 오후 11시 30분 회의", new Date(2027, 11, 31));
  assert.equal(event.error, undefined);
  assert.equal(toLocalYmd(event.date), "2028-02-29");
  assert.deepEqual([event.hour, event.min], [23, 30]);
});

test("PC와 모바일 모두 23시 이후에 다음 날 종료 시각을 붙이지 않는다", () => {
  assert.deepEqual(eventFormTimes(parseEvent("23:30 운동")), { startTime: "23:30", endTime: "" });
  assert.deepEqual(eventFormTimes(parseEvent("22:30 운동")), { startTime: "22:30", endTime: "23:30" });
});

test("PC와 모바일에서 끝 시간만 입력하거나 시작보다 늦지 않으면 해당 필드를 안내한다", () => {
  assert.equal(eventTimeError(false, "", "17:30")?.field, "start");
  assert.equal(eventTimeError(false, "17:30", "17:30")?.field, "end");
  assert.equal(eventTimeError(false, "17:30", "16:00")?.field, "end");
  assert.equal(eventTimeError(false, "16:00", "17:30"), null);
  assert.equal(eventTimeError(false, "23:30", ""), null);
  assert.equal(eventTimeError(false, "", ""), null);
  assert.equal(eventTimeError(true, "", "17:30"), null);
});
