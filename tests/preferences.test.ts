import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { startPreferencesSync } from "@/data/preferences";
import type { Database } from "@/data/source/db.types";
import { fetchRemotePreferences, saveRemotePreferences } from "@/data/source/preferences-remote";
import { createPreferencesStore, type PreferenceValues } from "@/store/preferences";

const tickPromises = () => new Promise<void>((resolve) => setImmediate(resolve));

function memoryStorage(initial?: string) {
  const entries = new Map<string, string>();
  if (initial) entries.set("dayflow.preferences", initial);
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value); },
    removeItem: (key: string) => { entries.delete(key); },
  };
}

test("계정별 캐시를 분리하고 소유자가 없는 기존 설정은 게스트에만 적용한다", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const storage = memoryStorage(JSON.stringify({
    state: { tweaks: { dark: true, accent: "coral", payday: 20, forceMobile: true } },
  }));
  const store = createPreferencesStore(() => storage);
  const writes: Array<{ userId: string; values: PreferenceValues }> = [];
  const remote = {
    read: async (userId: string) => userId === "a" ? { accent: "mint", payday: 25 } : {},
    write: async (userId: string, values: PreferenceValues) => {
      writes.push({ userId, values });
      return true;
    },
  };

  assert.equal(store.getState().tweaks.payday, 20);
  const stopA = startPreferencesSync("a", store, remote);
  await tickPromises();
  assert.equal(store.getState().tweaks.dark, false);
  assert.equal(store.getState().tweaks.payday, 25);
  store.getState().setTweak("dark", true);
  t.mock.timers.tick(600);
  await tickPromises();
  stopA();
  assert.equal(store.getState().tweaks.payday, 20);

  const stopB = startPreferencesSync("b", store, remote);
  await tickPromises();
  assert.equal(store.getState().tweaks.payday, undefined);
  assert.equal(store.getState().tweaks.dark, false);
  assert.equal(store.getState().tweaks.accent, "yellow");
  assert.equal(store.getState().tweaks.forceMobile, true);
  assert.deepEqual(writes, [{ userId: "a", values: { accent: "mint", payday: 25, dark: true } }]);
  stopB();

  const restored = createPreferencesStore(() => storage);
  assert.equal(restored.getState().tweaks.payday, 20);
  restored.getState().activate("a");
  assert.equal(restored.getState().tweaks.payday, 25);
  restored.getState().activate("b");
  assert.equal(restored.getState().tweaks.payday, undefined);
});

test("조회에 실패하면 쓰지 않고 복구 후 변경한 키와 서버 설정을 합친다", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const storage = memoryStorage();
  const store = createPreferencesStore(() => storage);
  let server: PreferenceValues | null = null;
  const writes: PreferenceValues[] = [];
  const remote = {
    read: async () => server,
    write: async (_userId: string, values: PreferenceValues) => {
      writes.push(values);
      return true;
    },
  };

  const stop = startPreferencesSync("a", store, remote);
  await tickPromises();
  store.getState().setTweak("dark", true);
  store.getState().setTweak("payday", undefined);
  t.mock.timers.tick(600);
  await tickPromises();
  assert.deepEqual(writes, []);
  stop();

  const restored = createPreferencesStore(() => storage);
  server = { accent: "mint", payday: 25, forceMobile: true };
  const stopRestored = startPreferencesSync("a", restored, remote);
  await tickPromises();
  assert.deepEqual(writes, [{ accent: "mint", dark: true }]);
  assert.equal(restored.getState().tweaks.forceMobile, false);
  assert.equal(restored.getState().tweaks.payday, undefined);
  assert.deepEqual(restored.getState().accounts.a.dirty, []);
  stopRestored();
});

test("이전 계정의 대기 중이던 조회 결과는 로그아웃 후 적용되지 않는다", async () => {
  const store = createPreferencesStore(memoryStorage);
  let resolveA!: (values: PreferenceValues) => void;
  const pendingA = new Promise<PreferenceValues>((resolve) => { resolveA = resolve; });
  const remote = {
    read: async (userId: string) => userId === "a" ? pendingA : { accent: "mint" },
    write: async () => assert.fail("계정 전환으로 서버에 쓰지 않는다"),
  };

  const stopA = startPreferencesSync("a", store, remote);
  stopA();
  const stopB = startPreferencesSync("b", store, remote);
  await tickPromises();
  resolveA({ accent: "lilac", payday: 30 });
  await tickPromises();
  assert.equal(store.getState().tweaks.accent, "mint");
  assert.equal(store.getState().tweaks.payday, undefined);
  assert.equal(store.getState().accounts.a, undefined);
  stopB();
});

test("쓰기 실패 후 다음 저장은 서버의 최근 설정도 유지한다", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const store = createPreferencesStore(memoryStorage);
  let server: PreferenceValues = { payday: 25 };
  const writes: PreferenceValues[] = [];
  const remote = {
    read: async () => server,
    write: async (_userId: string, values: PreferenceValues) => {
      writes.push(values);
      return writes.length > 1;
    },
  };
  const stop = startPreferencesSync("a", store, remote);
  await tickPromises();
  store.getState().setTweak("dark", true);
  t.mock.timers.tick(600);
  await tickPromises();
  assert.deepEqual(store.getState().accounts.a.dirty, ["dark"]);

  server = { payday: 15 };
  store.getState().setTweak("accent", "mint");
  t.mock.timers.tick(600);
  await tickPromises();
  assert.deepEqual(writes, [
    { payday: 25, dark: true },
    { payday: 15, dark: true, accent: "mint" },
  ]);
  assert.deepEqual(store.getState().accounts.a.dirty, []);
  stop();
});

test("저장 중에 바꾼 설정도 이전 쓰기가 끝나면 저장한다", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const store = createPreferencesStore(memoryStorage);
  const writes: PreferenceValues[] = [];
  let resolveFirst!: (saved: boolean) => void;
  const firstWrite = new Promise<boolean>((resolve) => { resolveFirst = resolve; });
  const remote = {
    read: async () => ({}),
    write: async (_userId: string, values: PreferenceValues) => {
      writes.push(values);
      return writes.length === 1 ? firstWrite : true;
    },
  };
  const stop = startPreferencesSync("a", store, remote);
  await tickPromises();
  store.getState().setTweak("dark", true);
  t.mock.timers.tick(600);
  await tickPromises();
  store.getState().setTweak("dark", false);
  t.mock.timers.tick(600);
  await tickPromises();
  assert.deepEqual(writes, [{ dark: true }]);

  resolveFirst(true);
  await tickPromises();
  assert.deepEqual(writes, [{ dark: true }, { dark: false }]);
  assert.deepEqual(store.getState().accounts.a.dirty, []);
  stop();
});

test("재로그인은 같은 계정에서 이미 전송된 쓰기를 기다린다", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const store = createPreferencesStore(memoryStorage);
  const requests: string[] = [];
  let finishFirst!: (saved: boolean) => void;
  const pending = new Promise<boolean>((resolve) => { finishFirst = resolve; });
  const remote = {
    read: async (userId: string) => {
      requests.push(`read ${userId}`);
      return {};
    },
    write: async (userId: string, values: PreferenceValues) => {
      requests.push(`write ${userId} ${values.dark}`);
      return values.dark === true ? pending : true;
    },
  };
  const stopA = startPreferencesSync("a", store, remote);
  await tickPromises();
  store.getState().setTweak("dark", true);
  t.mock.timers.tick(600);
  await tickPromises();
  stopA();

  const stopB = startPreferencesSync("b", store, remote);
  await tickPromises();
  stopB();
  const stopReopenedA = startPreferencesSync("a", store, remote);
  store.getState().setTweak("dark", false);
  t.mock.timers.tick(600);
  await tickPromises();
  assert.deepEqual(requests, ["read a", "read a", "write a true", "read b"]);

  finishFirst(true);
  await tickPromises();
  assert.deepEqual(requests, ["read a", "read a", "write a true", "read b", "read a", "write a false"]);
  assert.deepEqual(store.getState().accounts.a.dirty, []);
  stopReopenedA();
});

test("열려 있던 다른 기기의 저장이 최근 설정과 스티커 크기를 지우지 않는다", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let server: PreferenceValues = {};
  const remote = {
    read: async () => structuredClone(server),
    write: async (_userId: string, values: PreferenceValues) => {
      server = structuredClone(values);
      return true;
    },
  };
  const pc = createPreferencesStore(memoryStorage);
  const phone = createPreferencesStore(memoryStorage);
  const stops = [startPreferencesSync("a", pc, remote), startPreferencesSync("a", phone, remote)];
  const settle = async () => {
    await tickPromises();
    t.mock.timers.tick(600);
    await tickPromises();
  };
  const resize = (store: typeof pc, id: string, size?: { width?: number; height: number }) => {
    const sizes = { ...store.getState().tweaks.stickySizes };
    if (size) sizes[id] = size;
    else delete sizes[id];
    store.getState().setTweak("stickySizes", sizes);
  };

  await settle();
  pc.getState().setTweak("dark", true);
  resize(pc, "desktop-1", { width: 300, height: 300 });
  await settle();
  resize(phone, "mobile-1", { height: 200 });
  await settle();
  assert.deepEqual(server, {
    dark: true,
    stickySizes: { "desktop-1": { width: 300, height: 300 }, "mobile-1": { height: 200 } },
  });
  assert.equal(phone.getState().tweaks.dark, true);

  // 초기화한 크기는 지워진 채로 남고 다른 기기의 크기는 유지된다.
  resize(pc, "desktop-1");
  await settle();
  assert.deepEqual(server.stickySizes, { "mobile-1": { height: 200 } });
  assert.deepEqual(pc.getState().accounts.a.dirty, []);
  assert.deepEqual(phone.getState().accounts.a.dirty, []);
  stops.forEach((stop) => stop());
});

test("원격 저장소는 빈 설정과 조회 실패를 구분하고 갱신된 행을 확인한다", async () => {
  let response: () => Response = () => Response.json([{ preferences: {} }]);
  const requests: URL[] = [];
  const writes: unknown[] = [];
  const client = createClient<Database>("https://dayflow-test.invalid", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (input, init) => {
        const request = new Request(input, init);
        requests.push(new URL(request.url));
        if (request.method === "PATCH") writes.push(await request.json());
        return response();
      },
    },
  });

  assert.deepEqual(await fetchRemotePreferences("a", client), {});
  response = () => Response.json({ message: "unavailable" }, { status: 400 });
  assert.equal(await fetchRemotePreferences("a", client), null);
  response = () => Response.json([]);
  assert.equal(await fetchRemotePreferences("a", client), null);
  assert.equal(await saveRemotePreferences("a", { dark: true }, client), false);
  response = () => Response.json([{ id: "a" }]);
  assert.equal(await saveRemotePreferences("a", {
    dark: true,
    notifications: { reminder: true, unused: undefined },
  }, client), true);
  assert.ok(requests.every((url) => url.searchParams.get("id") === "eq.a"));
  assert.deepEqual(writes, [
    { preferences: { dark: true } },
    { preferences: { dark: true, notifications: { reminder: true } } },
  ]);
});
