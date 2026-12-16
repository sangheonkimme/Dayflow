import assert from "node:assert/strict";
import test from "node:test";
import { repositoryActions } from "@/data/repositoryActions";
import { createMockSource } from "@/data/source/mock";
import { recent } from "@/data/transactions";
import type { Txn } from "@/types";

const original = { id: 1, text: "첫 번째", done: false };
const second = { id: 2, text: "두 번째", done: false };

for (const operation of ["upsert", "remove"] as const) {
  test(`${operation} 실패 시 다른 행에서 성공한 변경은 유지한다`, async () => {
    const repo = createMockSource({ seed: false }).checklist;
    repo.store.setAll([original, second]);
    let fail!: (err: Error) => void;
    const failure = new Promise<never>((_, reject) => { fail = reject; });
    const actions = repositoryActions({
      ...repo,
      upsert: (item) => item.id === original.id ? failure : repo.upsert(item),
      remove: () => failure,
    }, () => true, true);
    const result = operation === "upsert"
      ? actions.upsert({ ...original, done: true })
      : actions.remove(original.id);
    assert.equal(repo.store.getSnapshot().find((r) => r.id === 1)?.done, operation === "upsert" ? true : undefined);
    const saved = await actions.upsert({ ...second, done: true });
    fail(new Error("offline"));
    await assert.rejects(result, /offline/);
    assert.deepEqual(repo.store.getSnapshot(), [original, saved]);
  });
}

test("같은 행을 두 화면에서 수정하면 먼저 보낸 요청이 끝난 뒤 다음 요청을 실행한다", async () => {
  const repo = createMockSource({ seed: false }).checklist;
  repo.store.setAll([original]);
  const calls: string[] = [];
  const shared = { ...repo, upsert: async (item: Partial<typeof original>) => {
    calls.push(item.text!);
    return repo.upsert({ ...original, ...item });
  } };
  const first = repositoryActions(shared, () => true, true);
  const next = repositoryActions(shared, () => true, true);
  const a = first.upsert({ ...original, text: "A" });
  const b = next.upsert({ ...original, text: "B" });
  assert.deepEqual(calls, ["A"]);
  await Promise.all([a, b]);
  assert.deepEqual(calls, ["A", "B"]);
  assert.equal(repo.store.getSnapshot()[0].text, "B");
});

test("최근 거래는 시각이 같아도 원래 순서를 유지하고 전체 정렬과 일치한다", () => {
  const rows: Txn[] = Array.from({ length: 10000 }, (_, i) => ({
    id: i, label: "거래", amount: 1, type: "in", date: `2026-12-${10 + i % 19}`,
    time: i % 2 ? undefined : "10:30",
  }));
  const expected = [...rows].sort((a,b) =>
    b.date.localeCompare(a.date) || (b.time ?? "").localeCompare(a.time ?? ""));
  assert.deepEqual(recent(rows, 5), expected.slice(0, 5));
  assert.deepEqual(recent(rows, 0), []);
});
