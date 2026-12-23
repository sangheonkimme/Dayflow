import test from "node:test";
import assert from "node:assert/strict";
import { categoryKey, detectPayments, partyName } from "@/lib/ledger-automation";
import { applyPrevious, editImportLabel, reviewStatement } from "@/lib/transaction-import";
import type { Txn } from "@/types";

const rows: Txn[] = ["2025-12-31", "2026-01-31", "2026-02-28"].map((date, id) => ({
  id, date, type: "out", label: "테스트 영상", cat: "구독", amount: -12300,
}));
const date = "2026-03-03";
const detect = (items: Txn[]) => detectPayments(items, date, [], []);

test("연말과 2월 말일을 넘긴 결제는 다음 달 말일로 추천한다", () => {
  const [candidate] = detect(rows);
  assert.equal(candidate.day, 31);
  assert.equal(candidate.nextMonth, "2026-03-01");
  assert.equal(candidate.amount, 12300);
  assert.equal(detectPayments(rows, "2026-02-28", [], [])[0].nextMonth, "2026-03-01");
  assert.equal(detectPayments(rows, "2026-04-01", [], []).length, 0);
});

test("누락·금액 변동·복수 결제·다른 상대·기존 등록은 추천하지 않는다", () => {
  for (const change of [{ date: "2025-11-30" }, { date: "2025-12-20" }, { amount: -1 },
    { counterparty: "가나다" }, { cat: "이체" }, { type: "in" as const }]) {
    assert.deepEqual(detect([{ ...rows[0], ...change }, ...rows.slice(1)]), []);
  }
  assert.deepEqual(detect([...rows, rows[1]]), []);
  assert.deepEqual(detectPayments(rows, date, [], [
    { id: 1, name: "테스트 영상", cat: "기타", price: 12300, cycle: "월", status: "active" },
  ]), []);
  assert.deepEqual(detectPayments(rows, date, [
    { id: "x", label: "테스트 영상", kind: "out", category: "구독", amount: 12300, billing_day: 31, next_month: date },
  ], []), []);
});

test("저장 규칙은 입출금을 구분하고 이체 선택과 수동 분류를 보존한다", () => {
  assert.equal(partyName("홍*동"), "");
  assert.equal(categoryKey("out", "  A   B "), "out:a b");
  const statement = [
    "No.|거래일시|적요|기재내용|찾으신금액|맡기신금액|거래후 잔액|취급기관",
    "1|2026.02.12 11:14|모바일|농협가나다|850|0|0|지점",
    "2|2026.02.12 08:08|카드|테스트 영상|3,500|0|850|지점",
  ].join("\n");
  const history = [{ ...rows[0], label: "월세", cat: "주거", counterparty: "가나다" }];
  const [transfer, card] = reviewStatement(statement, history, new Map([
    ["out:가나다", "교통"], ["in:가나다", "월급"], ["out:테스트 영상", "쇼핑"],
  ])).rows;
  assert.equal(transfer.selected, false);
  assert.equal(transfer.txn.cat, "교통");
  assert.equal(applyPrevious(transfer).txn.cat, "교통");
  assert.equal(editImportLabel(transfer, "커피").txn.cat, "교통");
  assert.equal(card.txn.cat, "쇼핑");
  assert.equal(applyPrevious({ ...transfer, categoryPicked: true, ruleApplied: false,
    txn: { ...transfer.txn, cat: "식비" } }).txn.cat, "식비");
});
