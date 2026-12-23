import assert from "node:assert/strict";
import test from "node:test";
import { createTransactionIndex } from "@/screens/txns/summary";
import type { Txn } from "@/types";

const txns: Txn[] = [
  { id: 1, label: "커피", date: "2026-01-01", type: "out", amount: -3000, cat: "식비" },
  { id: "2", label: "급여", date: "2026-01-01", type: "in", amount: 8000, time: "09:00" },
  { id: 3, label: "기타", date: "2026-01-01", type: "out", amount: -1000, time: "10:00" },
];

test("최근 12개월만 합산하고 연도가 바뀌어도 월별 합계와 내역이 일치한다", () => {
  const index = createTransactionIndex([
    ...txns,
    { ...txns[0], date: "2025-01-31" },
    { ...txns[0], date: "2025-02-01" },
    { ...txns[0], date: "2026-02-01" },
  ]);
  const trend = index.trend("2026-01");
  assert.equal(trend.length, 12);
  assert.equal(trend[0].key, "2025-02");
  assert.equal(trend[0].expense, 3000);
  assert.deepEqual(index.totals("2026-01"), { income: 8000, expense: 4000 });
  assert.deepEqual(trend.at(-1), { key: "2026-01", m: 1, ...index.totals("2026-01") });
  assert.equal(trend.reduce((sum, row) => sum + row.expense, 0), 7000);
});

test("분류별 지출은 수입을 제외하고 분류 없는 지출은 기타에 포함한다", () => {
  const index = createTransactionIndex(txns);
  assert.deepEqual(index.spending("2026-01"), {
    total: 4000,
    rows: [
      { name: "식비", amount: 3000, pct: 75 },
      { name: "기타", amount: 1000, pct: 25 },
    ],
  });
  assert.deepEqual(index.monthRows("2026-01").map((t) => t.id), [3, "2", 1]);
  assert.deepEqual(txns.map((t) => t.id), [1, "2", 3]);
});

test("분류·결제수단 선택지는 전체 거래를 유지하고 필터는 선택한 달에 적용한다", () => {
  const current: Txn = { ...txns[0], pay: "카드", memo: "Cafe Receipt" };
  const index = createTransactionIndex([
    current,
    txns[1],
    { ...txns[2], note: "CAFE", time: "10:00" },
    { ...current, id: 4, date: "2026-02-01", cat: "교통", pay: "현금" },
  ]);
  const all = { type: "all", cat: "all", pay: "all", query: "" } as const;
  assert.deepEqual(index.categories, ["교통", "식비"]);
  assert.deepEqual(index.payments, ["카드", "현금"]);
  assert.strictEqual(index.filter("2026-01", all), index.monthRows("2026-01"));
  assert.deepEqual(index.filter("2026-01", { ...all, query: "cafe" }).map((t) => t.id), [3, 1]);
  assert.deepEqual(index.filter("2026-01", { type: "out", cat: "식비", pay: "카드", query: "cafe" }), [current]);
  assert.deepEqual(index.filter("2026-01", { ...all, type: "in", query: "cafe" }), []);
  assert.deepEqual(index.totals("2025-01"), { income: 0, expense: 0 });
  assert.deepEqual(index.spending("2025-01"), { total: 0, rows: [] });
});

test("대량 거래에서 반복 검색과 추이는 이전 달 전체를 다시 읽지 않는다", () => {
  let historicalReads = 0;
  let labelReads = 0;
  const historical = Array.from({ length: 12_000 }, (_, id): Txn => ({
    ...txns[0], id,
    get date() { historicalReads++; return "2025-02-01"; },
    get amount() { historicalReads++; return -200; },
  }));
  const current: Txn = {
    ...txns[0], id: "current",
    get label() { labelReads++; return "Cafe"; },
  };
  const index = createTransactionIndex([...historical, current]);
  assert.equal(historicalReads, historical.length * 2);
  const filters = { type: "all", cat: "all", pay: "all" } as const;
  for (const query of ["c", "ca", "caf", "cafe"]) {
    assert.deepEqual(index.filter("2026-01", { ...filters, query }).map((t) => t.id), [current.id]);
  }
  assert.equal(index.trend("2026-01")[0].expense, historical.length * 200);
  assert.equal(index.trend("2026-02").at(-1)?.income, 0);
  assert.equal(historicalReads, historical.length * 2);
  assert.equal(labelReads, 1);
});

test("월별 검색은 거래 상대 이름을 분류 필터와 함께 적용한다", () => {
  const match = { ...txns[0], counterparty: "Sample 상점" };
  const outsideMonth = { ...match, id: 4, date: "2026-02-01" };
  const index = createTransactionIndex([match, txns[1], txns[2], outsideMonth]);
  const filters = { type: "out", cat: "식비", pay: "all", query: "sample" } as const;
  assert.deepEqual(index.filter("2026-01", filters), [match]);
  assert.deepEqual(index.filter("2026-01", { ...filters, cat: "교통" }), []);
});

test("기존 식비·교통과 새 카페·유류비를 월별 지출에서 따로 합산한다", () => {
  const categories = ["식비", "교통", "카페", "유류비"];
  const index = createTransactionIndex(categories.map((cat, id) => ({
    ...txns[0], id, cat, amount: -(id + 1) * 1000,
  })));
  const { rows, total } = index.spending("2026-01");
  assert.equal(total, 10000);
  assert.deepEqual(rows.map(({ name, amount }) => [name, amount]), [
    ["유류비", 4000], ["카페", 3000], ["교통", 2000], ["식비", 1000],
  ]);
});
