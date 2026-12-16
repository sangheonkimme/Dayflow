import assert from "node:assert/strict";
import test from "node:test";
import {
  groupLedgerHistory,
  ledgerFilterCounts,
  ledgerHistoryPage,
} from "@/screens/mobile/tabs/ledgerHistory";
import type { Txn } from "@/types";

function txn(id: number, date: string, overrides: Partial<Txn> = {}): Txn {
  return { id, date, type: "out", amount: -500, label: String(id), ...overrides };
}

test("a dense transaction day renders in batches while retaining its full total", () => {
  const denseDay = Array.from({ length: 2500 }, (_, i) => txn(i, "2026-12-16"));
  const older = txn(2501, "2026-12-15");
  const history = groupLedgerHistory([older, ...denseDay], "all");

  const first = ledgerHistoryPage(history, 1);
  assert.equal(first.hasMore, true);
  assert.deepEqual(first.days.map(({ date, total, items }) => [date, total, items.length]), [
    ["2026-12-16", -1_250_000, 100],
  ]);
  assert.deepEqual(first.days[0].items, denseDay.slice(0, 100));

  const second = ledgerHistoryPage(history, 2);
  assert.deepEqual(second.days[0].items, denseDay.slice(0, 200));
  assert.equal(second.days[0].total, first.days[0].total);

  const boundary = ledgerHistoryPage(history, 25);
  assert.equal(boundary.days[0].items.length, 2500);
  assert.equal(boundary.hasMore, true);

  const complete = ledgerHistoryPage(history, 26);
  assert.equal(complete.hasMore, false);
  assert.deepEqual(complete.days.flatMap(({ items }) => items), [...denseDay, older]);
});

test("sparse histories still show the newest ten dates first", () => {
  const txns = Array.from({ length: 14 }, (_, i) =>
    txn(i, `2026-12-${String(i + 1).padStart(2, "0")}`),
  );
  const history = groupLedgerHistory(txns, "all");
  const first = ledgerHistoryPage(history, 1);
  assert.equal(first.hasMore, true);
  assert.equal(first.days.length, 10);
  assert.equal(first.days[0].date, "2026-12-14");
  assert.equal(first.days.at(-1)?.date, "2026-12-05");
  assert.equal(ledgerHistoryPage(history, 2).hasMore, false);
});

test("filter counts and date totals use the same transaction categories", () => {
  const date = "2026-12-16";
  const txns = [
    txn(1, date, { cat: "구독" }),
    txn(2, date, { cat: "기타" }),
    txn(3, date, { type: "in", amount: 700 }),
    txn(4, date, { type: "in", cat: "월급", amount: 2000 }),
  ];

  assert.deepEqual(ledgerFilterCounts(txns), { all: 4, out: 2, in: 2, sub: 1, uncat: 2 });
  assert.equal(groupLedgerHistory(txns, "all")[0].total, 1700);
  assert.equal(groupLedgerHistory(txns, "out")[0].total, -1000);
  assert.equal(groupLedgerHistory(txns, "in")[0].total, 2700);
  assert.equal(groupLedgerHistory(txns, "sub")[0].total, -500);
  assert.equal(groupLedgerHistory(txns, "uncat")[0].total, 200);
  assert.deepEqual(ledgerHistoryPage(groupLedgerHistory([], "all"), 1), { days: [], hasMore: false });
});
