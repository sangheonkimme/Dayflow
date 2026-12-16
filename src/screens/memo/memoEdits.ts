import { createSaveQueue, type SaveStatus } from "@/lib/saveQueue";
import type { MemoDoc } from "@/types";

type Patch = Partial<Pick<MemoDoc, "title" | "body" | "tags" | "folder" | "starred" | "pinned">>;

/** 저장 중인 변경과 아직 제출하지 않은 입력을 서버 응답보다 우선해서 보여 준다. */
export function createMemoEdits(persist: (patch: Patch) => Promise<void>) {
  let submitted: Patch = {};
  let draft: Pick<Patch, "title" | "body"> = {};
  let status: SaveStatus = "idle";
  const snapshot = () => ({
    patch: { ...submitted, ...draft },
    dirty: draft.title !== undefined || draft.body !== undefined,
    status,
  });
  let current = snapshot();
  const listeners = new Set<() => void>();
  function notify() {
    current = snapshot();
    listeners.forEach((listener) => listener());
  }

  const queue = createSaveQueue<Patch>(persist, (next) => {
    status = next;
    if (next === "saved") submitted = {};
    notify();
  });

  function save(patch: Patch) {
    submitted = { ...submitted, ...patch };
    const result = queue.save(patch);
    notify();
    return result;
  }

  function commit(field: "title" | "body") {
    const value = draft[field];
    if (value === undefined) return;
    delete draft[field];
    void save({ [field]: value });
  }

  async function flush() {
    // 대기 중에 추가 입력이 들어와도 마지막 변경까지 저장한 뒤 화면을 떠난다.
    do {
      const patch = draft;
      draft = {};
      const hasDraft = patch.title !== undefined || patch.body !== undefined;
      if (!(await (hasDraft ? save(patch) : queue.flush()))) return false;
    } while (current.dirty || queue.isWriting());
    return true;
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => current,
    stage(field: "title" | "body", value: string) {
      draft[field] = value;
      notify();
    },
    save,
    commit,
    flush,
    async removeAfterSave(remove: () => Promise<void>) {
      if (!(await flush())) return false;
      await remove();
      return true;
    },
  };
}
