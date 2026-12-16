import { useMemo, useSyncExternalStore } from "react";
import { isCurrentRepository } from "@/data/source";
import { repositoryActions } from "./repositoryActions";
import type { Repository } from "./source/types";
import type { Identifiable, Status } from "./store";

export interface RepositoryQueryView<T extends Identifiable>
  extends Pick<Repository<T>, "upsert" | "remove"> {
  data: readonly T[];
  status: Status;
  error: Error | null;
  isLoading: boolean;
}

// 대시보드가 초기 조회를 마친 뒤 마운트한다. 화면마다 별도 목록 캐시를 만들지 않는다.
export function useRepositoryQuery<T extends Identifiable>(
  repo: Repository<T>,
  { optimistic = false }: { optimistic?: boolean } = {},
): RepositoryQueryView<T> {
  const { store } = repo;
  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getViewSnapshot,
    store.getViewSnapshot,
  );
  const actions = useMemo(
    () => repositoryActions(repo, isCurrentRepository, optimistic),
    [repo, optimistic],
  );
  return useMemo(() => ({
    ...snapshot,
    isLoading: snapshot.status === "loading" || snapshot.status === "idle",
    ...actions,
  }), [snapshot, actions]);
}
