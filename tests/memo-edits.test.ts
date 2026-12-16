import assert from "node:assert/strict";
import test from "node:test";
import { createMemoEdits } from "@/screens/memo/memoEdits";

function gate() {
  let release!: () => void;
  const wait = new Promise<void>((resolve) => { release = resolve; });
  return { wait, release };
}

test("첫 태그를 저장하는 동안 추가한 두 번째 태그도 보존한다", async () => {
  const first = gate();
  let stored: string[] = [];
  const edits = createMemoEdits(async ({ tags }) => {
    await first.wait;
    stored = tags ?? [];
  });
  const add = (name: string) => edits.save({ tags: [...(edits.getSnapshot().patch.tags ?? stored), name] });
  void add("업무");
  await Promise.resolve();
  void add("회의");
  assert.deepEqual(edits.getSnapshot().patch.tags, ["업무", "회의"]);
  first.release();
  assert.equal(await edits.flush(), true);
  assert.deepEqual(stored, ["업무", "회의"]);
  assert.deepEqual(edits.getSnapshot().patch, {});
});

test("늦게 완료된 제목 저장이 편집 중인 한글과 빈 본문을 지우지 않는다", async () => {
  const first = gate();
  const writes: unknown[] = [];
  const edits = createMemoEdits(async (patch) => {
    writes.push(patch);
    await first.wait;
  });
  edits.stage("title", "이전");
  edits.commit("title");
  await Promise.resolve();
  edits.stage("title", "새 제목");
  edits.stage("body", "");
  first.release();
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(edits.getSnapshot().dirty, true);
  assert.equal(edits.getSnapshot().patch.title, "새 제목");
  assert.equal(await edits.flush(), true);
  assert.deepEqual(writes, [{ title: "이전" }, { title: "새 제목", body: "" }]);
});

test("메모를 닫는 중 입력한 본문도 저장 완료를 기다린다", async () => {
  const first = gate();
  const writes: unknown[] = [];
  const edits = createMemoEdits(async (patch) => { writes.push(patch); await first.wait; });
  edits.stage("body", "첫 입력");
  const closing = edits.flush();
  await Promise.resolve();
  edits.stage("body", "마지막 입력");
  first.release();
  assert.equal(await closing, true);
  assert.deepEqual(writes, [{ body: "첫 입력" }, { body: "마지막 입력" }]);
});

test("저장이 실패하면 삭제하지 않고 재시도 때 최신 입력을 반영한다", async () => {
  let offline = true;
  let removed = false;
  const writes: unknown[] = [];
  const edits = createMemoEdits(async (patch) => {
    if (offline) throw new Error("offline");
    writes.push(patch);
  });
  edits.stage("body", "초안");
  assert.equal(await edits.removeAfterSave(async () => { removed = true; }), false);
  assert.equal(removed, false);
  assert.equal(edits.getSnapshot().status, "error");
  assert.equal(edits.getSnapshot().patch.body, "초안");
  offline = false;
  edits.stage("body", "수정한 초안");
  await edits.flush();
  assert.deepEqual(writes, [{ body: "수정한 초안" }]);
  assert.equal(removed, false);
});
