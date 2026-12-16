import assert from "node:assert/strict";
import test from "node:test";
import { matchesEvent, matchesMemo, matchesTransaction, searchGroup } from "@/data/recordSearch";
import type { MemoDoc, Txn } from "@/types";

test("메모 미리보기 뒤의 본문과 태그를 찾고 HTML 속성은 제외한다", () => {
  const memo: MemoDoc = {
    id: 1, title: "회의", folder: "work", tags: ["DayFlow"], starred: false,
    pinned: false, updated: "", word: 0, excerpt: "회의 시작",
    body: `<p class="secret">${"기록".repeat(100)}다음 일정</p>`,
  };
  assert.ok(matchesMemo("다음 일정", memo));
  assert.ok(matchesMemo("dayflow", memo));
  assert.equal(matchesMemo("secret", memo), false);
});

test("검색은 거래의 결제수단과 메모, 금액, 일정 장소를 포함한다", () => {
  const txn: Txn = {
    id: 1, label: "커피", amount: -3200, date: "2026-12-16", type: "out", pay: "카드", memo: "회의비",
  };
  for (const q of ["카드", "회의비", "3200"]) assert.ok(matchesTransaction(q, txn));
  assert.ok(matchesEvent("회의실", { id: "1", title: "회의", place: "회의실 A", date: txn.date }));
});

test("검색 결과가 많아도 표시할 행만 만들고 더 보기로 끝까지 접근한다", () => {
  const items = Array.from({ length: 2500 }, (_, i) => i);
  let renders = 0;
  const first = searchGroup(items, 5, (i) => { renders++; return i; });
  assert.equal(first.total, 2500);
  assert.equal(renders, 5);
  assert.deepEqual(first.hits, [0, 1, 2, 3, 4]);
  assert.equal(searchGroup(items, 2500, String).hits.at(-1), "2499");
});
