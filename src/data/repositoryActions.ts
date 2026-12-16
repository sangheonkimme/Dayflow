import type { Repository } from "./source/types";
import type { Identifiable } from "./store";

// 같은 저장소를 쓰는 여러 화면에서도 같은 ID의 요청만 순서대로 실행한다.
const writes = new WeakMap<object, Map<Identifiable["id"], Promise<unknown>>>();

async function write<R>(
  repo: object,
  id: Identifiable["id"] | undefined,
  run: () => Promise<R>,
): Promise<R> {
  if (id == null) return run();
  let pending = writes.get(repo);
  if (!pending) {
    pending = new Map();
    writes.set(repo, pending);
  }
  const prior = pending.get(id);
  const task = prior ? prior.then(run, run) : run();
  pending.set(id, task);
  try {
    return await task;
  } finally {
    if (pending.get(id) === task) pending.delete(id);
  }
}

export function repositoryActions<T extends Identifiable>(
  repo: Repository<T>,
  current: (repo: object) => boolean,
  optimistic = false,
): Pick<Repository<T>, "upsert" | "remove"> {
  const { store } = repo;
  const assertActive = () => {
    if (!current(repo)) throw new Error("Data repository was superseded");
  };

  function mutate<R>(id: T["id"] | undefined, input: Partial<T> | null, run: () => Promise<R>) {
    return write(repo, id, async () => {
      assertActive();
      const rows = store.getSnapshot();
      const index = optimistic && id != null ? rows.findIndex((row) => row.id === id) : -1;
      const previous = rows[index];
      if (previous) {
        if (input) store.upsert({ ...previous, ...input });
        else store.remove(previous.id);
      }
      try {
        // 저장소가 서버 응답 행 또는 삭제 결과를 이미 반영한다.
        const result = await run();
        assertActive();
        return result;
      } catch (error) {
        // 다른 레코드에서 동시에 성공한 변경은 유지한다.
        if (previous && current(repo)) {
          if (input) store.upsert(previous);
          else {
            const restored = [...store.getSnapshot()];
            restored.splice(index, 0, previous);
            store.setAll(restored);
          }
        }
        throw error;
      }
    });
  }

  return {
    upsert: (item) => mutate(item.id, item, () => repo.upsert(item)),
    remove: (id) => mutate(id, null, () => repo.remove(id)),
  };
}
