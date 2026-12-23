import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { TWEAK_DEFAULTS } from "@/data/lookups";
import type { Tweaks } from "@/types";

export type SetPreference = <K extends keyof Tweaks>(
  key: K,
  value: Tweaks[K],
) => void;

const DEVICE_KEYS = new Set(["authed", "forceMobile", "authPreview"]);

export type PreferenceValues = Record<string, unknown>;

export function accountPreferences(values: PreferenceValues): PreferenceValues {
  return Object.fromEntries(
    Object.entries(values).filter(([key, value]) => !DEVICE_KEYS.has(key) && value !== undefined),
  );
}

function devicePreferences(values: PreferenceValues): PreferenceValues {
  return Object.fromEntries(
    Object.entries(values).filter(([key]) => DEVICE_KEYS.has(key)),
  );
}

// 스티커 크기는 한 객체에 모여 있지만 스티커마다 따로 바뀐다. 통째로 합치면
// 다른 기기에서 바꾼 크기가 사라지므로 "stickySizes.<항목>" 단위로 변경을 기록한다.
const SIZES_KEY = "stickySizes";
const SIZES_PREFIX = `${SIZES_KEY}.`;

function stickySizes(values: PreferenceValues): PreferenceValues {
  const sizes = values[SIZES_KEY];
  return sizes && typeof sizes === "object" ? (sizes as PreferenceValues) : {};
}

function changedNames(name: string, before: PreferenceValues, after: PreferenceValues): string[] {
  if (name !== SIZES_KEY) return [name];
  const prev = stickySizes(before);
  const next = stickySizes(after);
  return Object.keys({ ...prev, ...next })
    .filter((id) => !Object.is(prev[id], next[id]))
    .map((id) => SIZES_PREFIX + id);
}

function readChange(values: PreferenceValues, name: string): unknown {
  return name.startsWith(SIZES_PREFIX)
    ? stickySizes(values)[name.slice(SIZES_PREFIX.length)]
    : values[name];
}

/** 서버 값 위에 이 기기에서 바꾼 항목만 덮어쓴다. */
function mergeChanges(remote: PreferenceValues, local: AccountPreferences): PreferenceValues {
  const merged = accountPreferences(remote);
  for (const name of local.dirty) {
    const value = readChange(local.values, name);
    if (!name.startsWith(SIZES_PREFIX)) {
      merged[name] = value;
      continue;
    }
    const sizes = { ...stickySizes(merged) };
    const id = name.slice(SIZES_PREFIX.length);
    if (value === undefined) delete sizes[id];
    else sizes[id] = value;
    merged[SIZES_KEY] = sizes;
  }
  return merged;
}

interface AccountPreferences {
  values: PreferenceValues;
  dirty: string[];
}

interface PersistedPreferences {
  device: PreferenceValues;
  guest: PreferenceValues;
  accounts: Record<string, AccountPreferences>;
}

interface PreferencesState extends PersistedPreferences {
  userId: string | null;
  tweaks: Tweaks;
  setTweak: SetPreference;
  activate: (userId: string | null) => void;
  applyRemote: (userId: string, values: PreferenceValues) => void;
  markSaved: (userId: string, sent: AccountPreferences) => void;
}

const KEY = "dayflow.preferences";
const EMPTY_ACCOUNT: AccountPreferences = { values: {}, dirty: [] };

function visibleTweaks(state: PersistedPreferences, userId: string | null): Tweaks {
  const local = userId ? state.accounts[userId]?.values : state.guest;
  return { ...TWEAK_DEFAULTS, ...local, ...state.device };
}

export function createPreferencesStore(getStorage: () => StateStorage = () => localStorage) {
  return create<PreferencesState>()(
    persist(
      (set) => ({
        userId: null,
        device: {},
        guest: {},
        accounts: {},
        tweaks: { ...TWEAK_DEFAULTS },
        activate: (userId) =>
          set((state) => state.userId === userId
            ? state
            : { userId, tweaks: visibleTweaks(state, userId) }),
        setTweak: (key, value) => set((state) => {
          const name = String(key);
          const tweaks = { ...state.tweaks, [key]: value };
          if (DEVICE_KEYS.has(name)) {
            return { tweaks, device: { ...state.device, [key]: value } };
          }
          if (!state.userId) {
            return { tweaks, guest: { ...state.guest, [key]: value } };
          }

          const current = state.accounts[state.userId] ?? EMPTY_ACCOUNT;
          const values = { ...current.values, [key]: value };
          const account = {
            values,
            dirty: [...new Set([...current.dirty, ...changedNames(name, current.values, values)])],
          };
          return { tweaks, accounts: { ...state.accounts, [state.userId]: account } };
        }),
        applyRemote: (userId, remote) => set((state) => {
          if (state.userId !== userId) return state;
          const local = state.accounts[userId] ?? EMPTY_ACCOUNT;
          const account = { values: mergeChanges(remote, local), dirty: local.dirty };
          const accounts = { ...state.accounts, [userId]: account };
          return { accounts, tweaks: visibleTweaks({ ...state, accounts }, userId) };
        }),
        markSaved: (userId, sent) => set((state) => {
          const current = state.accounts[userId];
          if (!current) return state;
          const dirty = current.dirty.filter(
            (key) => !sent.dirty.includes(key) || !Object.is(readChange(current.values, key), readChange(sent.values, key)),
          );
          if (dirty.length === current.dirty.length) return state;
          return { accounts: { ...state.accounts, [userId]: { ...current, dirty } } };
        }),
      }),
      {
        name: KEY,
        storage: createJSONStorage(getStorage),
        partialize: ({ device, guest, accounts }) => ({ device, guest, accounts }),
        merge: (stored, state) => {
          const saved = stored as (Partial<PersistedPreferences> & { tweaks?: Tweaks }) | undefined;
          // 이전 저장값에는 계정 정보가 없다. 게스트와 기기 설정으로만 유지한다.
          const legacy = saved?.tweaks ?? {};
          const data = {
            device: saved?.device ?? devicePreferences(legacy),
            guest: saved?.guest ?? accountPreferences(legacy),
            accounts: saved?.accounts ?? {},
          };
          return { ...state, ...data, tweaks: visibleTweaks(data, state.userId) };
        },
      },
    ),
  );
}

export const usePreferencesStore = createPreferencesStore();

// EDITMODE postMessage 브릿지 — tweaks가 바뀔 때마다 부모 iframe에 알림
if (typeof window !== "undefined") {
  usePreferencesStore.subscribe((state, prev) => {
    if (state.tweaks === prev.tweaks) return;
    try {
      window.parent?.postMessage(
        { type: "__edit_mode_set_keys", edits: state.tweaks },
        "*",
      );
    } catch {
      /* not in iframe — silent */
    }
  });
}
