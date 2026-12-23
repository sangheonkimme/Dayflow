import assert from "node:assert/strict";
import test from "node:test";
import { parseWoori } from "@/lib/woori-import";

const columns = ["No.", "거래일시", "적요", "기재내용", "찾으신금액", "맡기신금액", "거래후 잔액", "취급기관"];
const pipeHeader = columns.join("|");
const sampleDate = "2026.12.16 11:14";

test("파이프 헤더와 원본 줄 번호를 읽고 잔액 및 기관은 제외한다", () => {
  const text = [
    "\uFEFF조회 결과",
    "",
    `| ${columns.join(" | ")} |`,
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
    `| 1 | ${sampleDate} | 체크카드 | 샘플 카페 | 4,500 | 0 | 99,999 | 가상점 |`,
    "",
    "2|2026.12.17 09:05:42|급여|샘플 급여|0|3200000|0|가상점",
  ].join("\r\n");

  assert.deepEqual(parseWoori(text), {
    rows: [
      { line: 5, txn: { date: "2026-12-16", time: "11:14", label: "샘플 카페", amount: -4500, type: "out", cat: "카페" }, transfer: false },
      { line: 7, txn: { date: "2026-12-17", time: "09:05", label: "샘플 급여", amount: 3_200_000, type: "in", cat: "월급" }, transfer: false },
    ],
    errors: [],
  });
});

test("헤더가 없는 탭 붙여넣기와 모바일 이체 추정을 지원한다", () => {
  const { rows, errors } = parseWoori([
    [sampleDate, "모바일", "가나다", "59,670", "0"].join("\t"),
    [sampleDate, "모바일", "라*마", "", "1,200"].join("\t"),
    [sampleDate, "카드", "샘플 택시", "2,000", "-"].join("\t"),
    [sampleDate, "입금", "샘플 입금", "0", "10,000"].join("\t"),
    [sampleDate, "계좌이체", "", "55,000", "0"].join("\t"),
  ].join("\n"));

  assert.deepEqual(errors, []);
  assert.deepEqual(rows.map(({ txn, transfer }) => [txn.label, txn.amount, txn.cat, transfer]), [
    ["이체", -59_670, "이체", true],
    ["이체", 1200, "이체", true],
    ["샘플 택시", -2000, "교통", false],
    ["샘플 입금", 10000, "기타", false],
    ["계좌이체", -55000, "이체", true],
  ]);
});

test("CSV 인용 금액과 쉼표 및 따옴표가 포함된 상호를 해석한다", () => {
  const { rows, errors } = parseWoori([
    columns.join(","),
    `1,${sampleDate},카드,"샘플 카페, ""별관""","12,340원",0,"50,000",가상점`,
    `2,${sampleDate},카드,샘플 카페,12,000,0,"50,000",가상점`,
    `3,${sampleDate},카드,샘플 카페,1,000,0`,
  ].join("\n"));

  assert.equal(rows[0].txn.label, '샘플 카페, "별관"');
  assert.equal(rows[0].txn.amount, -12_340);
  assert.deepEqual(rows.map(({ line }) => line), [2]);
  assert.deepEqual(errors.map(({ line }) => line), [3, 4]);
});

test("잘못된 헤더를 헤더 없는 형식으로 재해석하지 않는다", () => {
  const row = `1|${sampleDate}|카드|샘플|100|0`;
  for (const header of [
    "No.|거래일시|적요|기재내용|맡기신금액",
    "No.|거래일시|적요|기재내용|찾으신금액|찾으신금액|맡기신금액",
    '"No.|거래일시|적요|기재내용|찾으신금액|맡기신금액',
  ]) {
    assert.throws(() => parseWoori(header + "\n" + row), /헤더와 열 이름/);
  }
});

test("긴 따옴표 셀을 읽을 때 셀의 내용과 금액을 분리한다", () => {
  const label = 'A"'.repeat(10_000);
  const escaped = label.replace(/"/g, '""');
  const text = [columns.join(","), `1,${sampleDate},카드,"${escaped}",100,0,,`].join("\n");
  const { rows, errors } = parseWoori(text);
  assert.deepEqual(errors, []);
  assert.equal(rows[0].txn.label.length, label.length);
  assert.equal(rows[0].txn.amount, -100);
});

test("잘못된 날짜, 분, 금액, 양쪽 금액, 빈 내용은 해당 행만 거부한다", () => {
  const { rows, errors } = parseWoori([
    pipeHeader,
    "1|2026.02.29 11:14|카드|샘플|100|0",
    "2|2026.02.28 11:60|카드|샘플|100|0",
    `3|${sampleDate}|카드|샘플|1,00|0`,
    `4|${sampleDate}|카드|샘플|100|200`,
    `5|${sampleDate}|카드|샘플|0|0`,
    `6|${sampleDate}|카드|샘플|1000000000000|0`,
    `7|${sampleDate}|||100|0`,
    `8|${sampleDate}|카드|샘플|100|0`,
  ].join("\n"));

  assert.deepEqual(rows.map(({ line }) => line), [9]);
  assert.deepEqual(errors.map(({ line }) => line), [2, 3, 4, 5, 6, 7, 8]);
  for (const { message } of errors) assert.match(message, /[가-힣]/);
});

test("인식할 수 없는 형식과 500행 초과 거래는 한국어 오류로 처리된다", () => {
  assert.throws(() => parseWoori("임의의 문자"), /은행 거래 내역 형식/);
  const lines = Array.from({ length: 500 }, (_, i) => `${i + 1}|${sampleDate}|카드|샘플|100|0`);
  assert.equal(parseWoori([pipeHeader, ...lines].join("\n")).rows.length, 500);
  assert.throws(() => parseWoori([pipeHeader, ...lines, lines[0]].join("\n")), /500행까지/);
});

test("CSV 열 제목이 없으면 천 단위 금액을 잘못 저장하지 않는다", () => {
  assert.throws(() => parseWoori("1,2026.04.01 11:00,카드,주유,35,000,0,0,가상점"), /열 제목/);
});

test("은행 이름과 겹치는 짧은 이름과 카드 상호는 잘라내지 않는다", () => {
  const { rows } = parseWoori([
    pipeHeader,
    `1|${sampleDate}|계좌이체|하나별|100|0`,
    `2|${sampleDate}|카드|농협마트|500|0`,
  ].join("\n"));
  assert.equal(rows[0].txn.counterparty, "하나별");
  assert.equal(rows[1].txn.label, "농협마트");
  assert.equal(rows[1].transfer, false);
});

test("토스 이체 이름과 현금 입출금, 자동이체를 구분하고 이체 원문을 남긴다", () => {
  const { rows } = parseWoori([
    pipeHeader,
    `1|${sampleDate}|오픈뱅킹|토스 최유나|45,000|0`,
    `2|${sampleDate}|체크카드|토스페이먼츠|9,900|0`,
    `3|${sampleDate}|ATM|현금인출|50,000|0`,
    `4|${sampleDate}|자동이체|SKT통신요금|69,000|0`,
    `5|${sampleDate}|카드|샘플 카페|4,500|0`,
    `6|${sampleDate}|자동이체|우리카드대금|320,000|0`,
    `7|${sampleDate}|자동이체|주택청약|100,000|0`,
    `8|${sampleDate}|자동이체|한국전력|42,000|0`,
    `9|${sampleDate}|자동이체|김지현|550,000|0`,
  ].join("\n"));
  assert.deepEqual(rows.map(({ txn, transfer, source, transferType }) =>
    [txn.label, txn.counterparty, txn.cat, transfer, source, transferType]), [
    ["이체", "최유나", "이체", true, "오픈뱅킹 · 토스 최유나", undefined],
    ["토스페이먼츠", undefined, "기타", false, undefined, undefined],
    ["현금인출", undefined, "이체", true, "ATM · 현금인출", "cash"],
    // 요금 자동이체는 지출이라 '이체'로 분류하지 않는다.
    ["SKT통신요금", undefined, "기타", true, "자동이체 · SKT통신요금", "bill"],
    ["샘플 카페", undefined, "카페", false, undefined, undefined],
    ["우리카드대금", undefined, "이체", true, "자동이체 · 우리카드대금", "autopay"],
    ["주택청약", undefined, "이체", true, "자동이체 · 주택청약", "autopay"],
    ["한국전력", undefined, "기타", true, "자동이체 · 한국전력", "bill"],
    ["이체", "김지현", "이체", true, "자동이체 · 김지현", undefined],
  ]);
});

test("분리된 시각과 다른 은행의 입출금 열을 인식한다", () => {
  const parsed = parseWoori("거래일자,거래시간,거래내용,출금액,입금액\n2026/12/18,14:30,점심,8000,0");
  assert.equal(parsed.rows[0].txn.amount, -8000);
  assert.equal(parsed.rows[0].txn.time, "14:30");
});

test("단일 금액은 방향이 분명할 때만 가져온다", () => {
  const parsed = parseWoori([
    "거래일시,구분,내용,거래금액(원)",
    '2026-12-18,출금,커피,"-4,500"',
    "2026-12-18,입금,환불,4500",
    "2026-12-18,,식비,-9000",
    "2026-12-18,,미확인,1000",
    "2026-12-18,입금,모순,-500",
    "2026-12-18,출금,모순,+500",
  ].join("\n"));
  assert.deepEqual(parsed.rows.map((r) => r.txn.amount), [-4500, 4500, -9000]);
  assert.equal(parsed.errors.length, 3);
});

test("적요 없이 받는분/보낸분 한 열만 있으면 사람 이름을 상대방으로 본다", () => {
  const { rows } = parseWoori([
    "거래일시,구분,받는분/보낸분,거래금액",
    "2026-12-18,출금,김지현,-550000",
    "2026-12-18,입금,박서준,30000",
    "2026-12-18,출금,스타벅스,-4500",
  ].join("\n"));
  assert.deepEqual(rows.map(({ txn, transfer }) => [txn.label, txn.counterparty, transfer]), [
    ["이체", "김지현", true],
    ["이체", "박서준", true],
    ["스타벅스", undefined, false],
  ]);
});
