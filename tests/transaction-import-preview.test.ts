import assert from "node:assert/strict";
import test from "node:test";
import { importSummary, readStatement, reviewStatement } from "@/lib/transaction-import";

const head = "No.|거래일시|적요|기재내용|찾으신금액|맡기신금액|거래후 잔액|취급기관";
const sample = [
  head,
  "1|2026.12.16 11:14|모바일|가나다|59,670|0|0|가상지점",
  "2|2026.12.16 09:02|펌뱅킹|테스트페이|2,300|0|59,670|가상지점",
  "3|2026.12.16 08:08|모바일|가나다|2,000|0|61,970|가상지점",
  "4|2026.12.15 23:39|모바일|주유|35,000|0|63,970|가상지점",
].join("\n");

test("이체 의심은 선택에서 빼고 승인된 거래만 합산한다", () => {
  const { rows, errors } = reviewStatement(sample, []);
  assert.deepEqual(errors, []);
  assert.deepEqual(rows.map((r) => r.selected), [false, true, false, true]);
  const { items, income, expense } = importSummary(rows);
  assert.equal(income, 0);
  assert.equal(expense, 37300);
  assert.deepEqual(items.map((t) => t.cat), ["기타", "유류비"]);
  assert.doesNotMatch(JSON.stringify(items), /가상지점|63,970|가나다/);
  rows[0].selected = true;
  rows[0].txn.label = "   ";
  assert.ok(importSummary(rows).invalid);
  rows[0].txn.label = "  공용 경비  ";
  assert.equal(importSummary(rows).items[0].label, "공용 경비");
  assert.equal(importSummary(rows).expense, 96970);
});

test("편집한 기존 거래와 파일 내부 중복을 구분하고 입금과 출금은 분리한다", () => {
  const { rows } = reviewStatement(sample + "\n" + [
    "5|2026.12.15 23:39|카드|주유|35000|0|0|가상지점",
    "6|2026.12.15 23:39|취소|주유 환불|0|35000|0|가상지점",
  ].join("\n"), [
    { id: 88, date: "2026-12-16", time: "09:02", label: "변경한 이름", amount: -2300, type: "out" },
  ]);
  assert.deepEqual(rows.map((r) => r.duplicate), [false, true, false, false, true, false]);
  const { items, income, expense } = importSummary(rows);
  assert.equal(items.length, 2);
  assert.equal(income, 35000);
  assert.equal(expense, 35000);
  assert.deepEqual(importSummary(rows).items, items);
  assert.equal(new Set(rows.map((r) => r.txn.id)).size, rows.length);
  assert.equal(importSummary(reviewStatement(sample, items).rows).expense, 2300);
});

test("UTF-8, CP949와 UTF-16 표를 읽고 용량 초과 및 엑셀 바이너리는 거부한다", async () => {
  assert.equal(await readStatement(new File([sample], "은행.TXT")), sample);
  assert.equal(await readStatement(new File([new Uint8Array([0xb0, 0xa1])], "표.csv")), "가");
  assert.equal(await readStatement(new File([Buffer.from("\uFEFF" + head, "utf16le")], "표.tsv")), head);
  await assert.rejects(readStatement(new File([head], "표.xlsx")), /엑셀/);
  await assert.rejects(readStatement(new File([new Uint8Array(1048577)], "표.txt")), /1MB/);
  assert.throws(() => reviewStatement("가".repeat(350000), []), /1MB/);
});
