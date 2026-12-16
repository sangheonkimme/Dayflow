import assert from "node:assert/strict";
import test from "node:test";
import { moveEventEnd } from "@/screens/mobile/sheets/eventTime";

test("모바일 일정의 시작을 바꾸면 기존 일정 길이를 유지한다", () => {
  assert.equal(moveEventEnd("10:15", "11:30", "14:45"), "16:00");
  assert.equal(moveEventEnd("10:15", "11:30", "00:15"), "01:30");
});

test("종료 시간이 없거나 시작 시간을 입력하는 중이면 종료 시간을 덮어쓰지 않는다", () => {
  assert.equal(moveEventEnd("09:00", "", "10:00"), "");
  assert.equal(moveEventEnd("", "11:00", "10:00"), "11:00");
  assert.equal(moveEventEnd("09:00", "11:00", ""), "11:00");
  assert.equal(moveEventEnd("11:00", "09:00", "08:00"), "09:00");
});

test("시작을 자정 직전으로 옮겨도 종료 시간이 다음 날로 넘어가지 않는다", () => {
  assert.equal(moveEventEnd("14:00", "15:00", "23:30"), "23:59");
  assert.equal(moveEventEnd("14:00", "15:00", "23:59"), "");
});
