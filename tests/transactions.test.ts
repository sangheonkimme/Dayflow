import assert from "node:assert/strict";
import test from "node:test";
import { toDomain, toRow } from "@/data/source/mappers/transactions";
import { parseQuickTxn, quickToDraft, txnAmountError } from "@/lib/txn-parse";

// node:test는 테스트 파일마다 별도 프로세스를 사용한다.
process.env.TZ = "Asia/Seoul";
const now = new Date(2026, 0, 1, 8, 30);

test("월초 거래를 UTC로 보낸 뒤 KST 날짜와 시각을 복원한다", () => {
  for (const time of [undefined, "00:00", "08:30", "12:30", "23:59"]) {
    const row = toRow(
      { date: "2026-12-01", time, type: "out", amount: -4800 },
      { userId: "user" },
    );
    assert.ok(row.occurred_at);
    if (time === "08:30") assert.equal(row.occurred_at, "2026-11-30T23:30:00.000Z");
    const txn = toDomain({
      ...row,
      id: "txn",
      created_at: row.occurred_at,
      occurred_at: row.occurred_at.replace("Z", "+00:00"),
      category_id: null,
      account_id: null,
      description: null,
      memo: null,
    });
    assert.deepEqual([txn.date, txn.time, txn.amount], ["2026-12-01", time ?? "00:00", -4800]);
  }
});

test("상호에 포함된 숫자와 실제 금액을 구분한다", () => {
  for (const amount of [25, 4800]) {
    const parsed = parseQuickTxn(`GS25 ${amount}`, "out", now);
    assert.equal(parsed.label, "GS25");
    assert.equal(parsed.amount, amount);
    assert.equal(parsed.cat, "식비");
  }
  assert.equal(parseQuickTxn("GS25", "out", now).amount, 0);
});

test("빠른 입력은 단위와 쉼표를 해석하고 거래 유형에 따라 부호를 붙인다", () => {
  for (const input of ["3만5천", "3.5w", "35k", "35,000원"]) {
    const parsed = parseQuickTxn(`점심 ${input}`, "out", now);
    assert.deepEqual(quickToDraft(parsed, "out", now), {
      label: "점심", date: "2026-01-01", time: "08:30", cat: "식비", amount: -35000, type: "out",
    });
  }
  const salary = parseQuickTxn("월급 3,200,000", "in", now);
  assert.equal(quickToDraft(salary, "in", now).amount, 3200000);
  assert.equal(parseQuickTxn("점심", "out", now).amount, 0);
});

test("어제 거래에 오늘 시각을 붙이지 않고 연말 날짜를 사용한다", () => {
  const parsed = parseQuickTxn("어제 커피 4500", "out", now);
  assert.deepEqual(quickToDraft(parsed, "out", now), {
    label: "커피", date: "2025-12-31", cat: "카페", amount: -4500, type: "out",
  });
});

test("금액만 적은 기록은 상세 입력에서 분류를 다시 고를 수 있다", () => {
  const quick = parseQuickTxn("12000", "out", now);
  assert.equal(quick.fallbackLabel, true);
  assert.equal(quickToDraft(quick, "out", now).label, "기타");
  assert.equal(parseQuickTxn("커피 12000", "out", now).fallbackLabel, false);
});

test("저장 가능한 금액 범위를 넘으면 자리수를 잘라 저장하지 않는다", () => {
  assert.equal(txnAmountError(999_999_999_999), "");
  assert.ok(txnAmountError(1_000_000_000_000));
  assert.ok(txnAmountError(0));
});

test("카페와 유류비를 식비·교통과 구분하고 카페 상호를 유지한다", () => {
  for (const [label, cat] of [
    ["카페봄", "카페"], ["카페 봄", "카페"], ["아침 커피", "카페"], ["스타벅스", "카페"],
    ["주유", "유류비"], ["이마트 주유소", "유류비"], ["GS칼텍스", "유류비"],
    ["점심", "식비"], ["주차", "교통"],
  ]) {
    const parsed = parseQuickTxn(label + " 4500", "out", now);
    assert.deepEqual([parsed.label, parsed.cat], [label, cat]);
  }
  assert.equal(parseQuickTxn("커피 4500 식비", "out", now).cat, "식비");
  assert.equal(parseQuickTxn("주유 환불 4500", "in", now).cat, "환급");
});

test("'약'이 들어간 다른 낱말은 건강으로 분류하지 않는다", () => {
  const cats = ["감기약 8000", "약국 12000", "주택청약 100000", "호텔 예약 90000", "계약금 50000", "약속 10000"]
    .map((input) => parseQuickTxn(input, "out", now).cat);
  assert.deepEqual(cats.slice(0, 2), ["건강", "건강"]);
  assert.ok(cats.slice(2).every((cat) => cat !== "건강"), cats.join(","));
});

test("빠른 기록은 날짜를 금액보다 먼저 분리하고 현지 연도를 쓴다", () => {
  for (const [word, date] of [
    ["3/2", "2026-03-02"], ["3월 2일", "2026-03-02"], ["2024년 2월 29일", "2024-02-29"],
    ["2025-12-31", "2025-12-31"], ["내일", "2026-01-02"], ["그저께", "2025-12-30"],
  ]) {
    const parsed = parseQuickTxn("GS25 500 " + word, "out", now);
    assert.equal(parsed.date, date);
    assert.equal(parsed.label, "GS25");
    assert.equal(parsed.amount, 500);
    assert.equal(quickToDraft(parsed, "out", now).time, undefined);
  }
  assert.equal(parseQuickTxn("2026-01-01 커피", "out", now).amount, 0);
  assert.equal(parseQuickTxn("오늘의집 4.5만", "out", now).label, "오늘의집");
  for (const word of ["2/29", "13월 1일", "어제 3/2"]) {
    assert.ok(parseQuickTxn(word + " 커피 4500", "out", now).dateError);
  }
});
