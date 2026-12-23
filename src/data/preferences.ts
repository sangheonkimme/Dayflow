import { useEffect } from "react";
import type { Tweaks } from "@/types";
import {
  accountPreferences,
  usePreferencesStore,
  type SetPreference,
} from "@/store/preferences";
import {
  fetchRemotePreferences,
  saveRemotePreferences,
} from "@/data/source/preferences-remote";

export type { SetPreference };

export function usePreferences(): [Tweaks, SetPreference] {
  const tweaks = usePreferencesStore((s) => s.tweaks);
  const setTweak = usePreferencesStore((s) => s.setTweak);
  return [tweaks, setTweak];
}

const PUSH_DEBOUNCE_MS = 600;
const preferencesRemote = { read: fetchRemotePreferences, write: saveRemotePreferences };
const storeWrites = new WeakMap<typeof usePreferencesStore, Map<string, Promise<boolean>>>();

export function startPreferencesSync(
  userId: string | null,
  store = usePreferencesStore,
  remote: typeof preferencesRemote = preferencesRemote,
): () => void {
  store.getState().activate(userId);
  if (!userId) return () => {};

  const writes = storeWrites.get(store) ?? new Map<string, Promise<boolean>>();
  storeWrites.set(store, writes);
  let stopped = false;
  let inFlight = false;
  let queued = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const active = () => !stopped && store.getState().userId === userId;

  const sync = async () => {
    if (!active()) return;
    if (inFlight) {
      queued = true;
      return;
    }

    inFlight = true;
    try {
      // 같은 계정의 재로그인은 이미 전송된 저장이 끝난 후 서버 값을 읽는다.
      const previousWrite = writes.get(userId);
      if (previousWrite) {
        await previousWrite;
        if (!active()) return;
      }

      // 저장은 설정 전체를 덮어쓴다. 다른 기기에서 바꾼 값을 지우지 않도록 매번 서버 값과 합친다.
      const values = await remote.read(userId);
      if (!active() || values == null) return;
      store.getState().applyRemote(userId, values);

      const snapshot = store.getState().accounts[userId];
      if (!snapshot?.dirty.length) return;
      const write = remote.write(userId, accountPreferences(snapshot.values));
      writes.set(userId, write);
      try {
        const saved = await write;
        if (saved) store.getState().markSaved(userId, snapshot);
      } finally {
        if (writes.get(userId) === write) writes.delete(userId);
      }
    } finally {
      inFlight = false;
      if (queued) {
        queued = false;
        if (store.getState().accounts[userId]?.dirty.length) void sync();
      }
    }
  };

  const unsubscribe = store.subscribe((state, previous) => {
    if (!active()) return;
    const dirty = state.accounts[userId]?.dirty;
    // 사용자 입력만 sync를 예약한다. 하이드레이션과 저장 확인은 제외한다.
    if (state.tweaks === previous.tweaks || !dirty?.length || dirty === previous.accounts[userId]?.dirty) return;
    clearTimeout(timer);
    timer = setTimeout(() => void sync(), PUSH_DEBOUNCE_MS);
  });
  void sync();
  return () => {
    stopped = true;
    clearTimeout(timer);
    unsubscribe();
    if (store.getState().userId === userId) store.getState().activate(null);
  };
}

export function usePreferencesSync(userId: string | null): void {
  useEffect(() => startPreferencesSync(userId), [userId]);
}
