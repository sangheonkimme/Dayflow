import assert from "node:assert/strict";
import test from "node:test";
import { createSaveQueue, type SaveStatus } from "@/lib/saveQueue";
import type { MemoDoc } from "@/types";
import { createMemoDraft } from "@/data/memos";

function deferred() {
  let finish!: () => void;
  const promise = new Promise<void>((resolve) => { finish = resolve; });
  return { promise, finish };
}

test("메모 자동저장은 본문 요청이 끝난 뒤 대기 중인 제목과 태그를 함께 쓴다", async () => {
  const started = deferred();
  const complete = deferred();
  const writes: Partial<MemoDoc>[] = [];
  const states: SaveStatus[] = [];
  const queue = createSaveQueue<Partial<MemoDoc>>(async (patch) => {
    writes.push(patch);
    if (writes.length === 1) {
      started.finish();
      await complete.promise;
    }
  }, (status) => states.push(status));

  const bodySave = queue.save({ body: "<p>본문</p>" });
  await started.promise;
  assert.equal(queue.save({ title: "제목" }), bodySave);
  assert.equal(queue.save({ tags: ["기록"] }), bodySave);
  assert.deepEqual(writes, [{ body: "<p>본문</p>" }]);
  complete.finish();

  assert.equal(await bodySave, true);
  assert.deepEqual(writes, [{ body: "<p>본문</p>" }, { title: "제목", tags: ["기록"] }]);
  assert.deepEqual(states, ["saving", "saved"]);
});

test("실패한 메모 변경은 새 입력을 우선해 다음 저장에 다시 보낸다", async () => {
  const started = deferred();
  const fail = deferred();
  const writes: Partial<MemoDoc>[] = [];
  const states: SaveStatus[] = [];
  const queue = createSaveQueue<Partial<MemoDoc>>(async (patch) => {
    writes.push(patch);
    if (writes.length === 1) {
      started.finish();
      await fail.promise;
      throw new Error("offline");
    }
  }, (status) => states.push(status));

  const first = queue.save({ body: "<p>이전 입력</p>", title: "제목" });
  await started.promise;
  void queue.save({ body: "<p>최신 입력</p>" });
  fail.finish();

  assert.equal(await first, false);
  assert.equal(await queue.flush(), true);
  assert.deepEqual(writes, [
    { body: "<p>이전 입력</p>", title: "제목" },
    { body: "<p>최신 입력</p>", title: "제목" },
  ]);
  assert.deepEqual(states, ["saving", "error", "saving", "saved"]);
});

test("같은 시점의 스티커 변경은 합쳐서 저장하고 실패 후 입력 없이 재시도할 수 있다", async () => {
  type Patch = { title?: string; text?: string };
  const writes: Patch[] = [];
  const queue = createSaveQueue<Patch>(async (patch) => {
    writes.push(patch);
    if (writes.length === 1) throw new Error("offline");
  }, () => {});
  const first = queue.save({ title: "약속" });
  void queue.save({ text: "오후" });
  assert.equal(queue.isWriting(), true);
  assert.equal(await first, false);
  assert.equal(queue.isWriting(), false);
  assert.equal(await queue.flush(), true);
  assert.deepEqual(writes, Array(2).fill({ title: "약속", text: "오후" }));
});

test("PC와 모바일 새 메모는 저장소가 ID를 발급하고 실제 폴더에만 저장한다", () => {
  const draft = createMemoDraft();
  assert.equal("id" in draft, false);
  for (const folder of ["all", "starred", "trash", "unknown"]) {
    assert.deepEqual(createMemoDraft(folder), draft);
  }
  assert.equal(draft.folder, "personal");
  assert.equal(createMemoDraft("work").folder, "work");
  assert.equal(createMemoDraft("study").folder, "study");
  draft.tags.push("테스트");
  assert.deepEqual(createMemoDraft().tags, []);
});
