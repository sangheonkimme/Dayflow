import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { startPreferencesSync } from "@/data/preferences";
import { createDataSourceController } from "@/data/source";
import type { Database } from "@/data/source/db.types";
import { createSupabaseSource } from "@/data/source/supabase";
import { createPreferencesStore, type PreferenceValues } from "@/store/preferences";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

test("logging out clears live snapshots and ignores old requests when a new account opens", async () => {
  const readStarted = deferred<void>();
  const writeStarted = deferred<void>();
  const finishOldRequests = deferred<void>();
  let delayOldNotes = false;
  const note = (userId: string, title: string) => ({
    id: `note-${userId}`,
    user_id: userId,
    title,
    tags: [],
    starred: false,
    pinned: false,
  });
  const client = createClient<Database>("https://dayflow-test.invalid", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (input, options) => {
        const request = new Request(input, options);
        const url = new URL(request.url);
        if (url.pathname !== "/rest/v1/notes") return Response.json([]);
        if (request.method === "POST") {
          const row = await request.json();
          assert.equal(row.user_id, "user-a");
          writeStarted.resolve();
          await finishOldRequests.promise;
          return Response.json(note("user-a", "Late write"));
        }
        const userId = url.searchParams.get("user_id")?.slice(3);
        if (userId === "user-a" && delayOldNotes) {
          readStarted.resolve();
          await finishOldRequests.promise;
          return Response.json([note(userId, "Late read")]);
        }
        assert.ok(userId);
        return Response.json([note(userId, `Memo for ${userId}`)]);
      },
    },
  });
  const controller = createDataSourceController((userId, assertActive) =>
    createSupabaseSource(client, userId, assertActive),
  );
  controller.configureDataSource({ mode: "live", userId: "user-a" });
  await controller.getReadyPromise();
  const oldNotes = controller.getDataSource().memos;
  assert.equal(oldNotes.store.getSnapshot()[0].title, "Memo for user-a");

  delayOldNotes = true;
  const oldRead = assert.rejects(oldNotes.init(), /superseded/);
  const oldWrite = assert.rejects(oldNotes.upsert({ title: "Late write" }), /superseded/);
  await Promise.all([readStarted.promise, writeStarted.promise]);

  controller.configureDataSource({ mode: "live", userId: null });
  assert.deepEqual(oldNotes.store.getSnapshot(), []);
  assert.throws(controller.getDataSource, /not ready/);
  controller.configureDataSource({ mode: "live", userId: "user-b" });
  await controller.getReadyPromise();
  const newNotes = controller.getDataSource().memos;
  assert.equal(newNotes.store.getSnapshot()[0].title, "Memo for user-b");

  finishOldRequests.resolve();
  await Promise.all([oldRead, oldWrite]);
  assert.deepEqual(oldNotes.store.getSnapshot(), []);
  assert.equal(newNotes.store.getSnapshot()[0].title, "Memo for user-b");

  controller.resetDataSource();
  assert.deepEqual(newNotes.store.getSnapshot(), []);
  assert.throws(controller.getDataSource, /not ready/);
  await controller.getReadyPromise();
  assert.notEqual(controller.getDataSource().memos, newNotes);
});

test("a sign-out invalidates pending mutations even when the same account signs back in before rendering", async () => {
  const requests: string[] = [];
  const client = createClient<Database>("https://dayflow-test.invalid", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (input, options) => {
        const request = new Request(input, options);
        if (request.method !== "GET") requests.push(new URL(request.url).pathname);
        return Response.json([]);
      },
    },
  });
  const controller = createDataSourceController((userId, assertActive) =>
    createSupabaseSource(client, userId, assertActive),
  );
  const session = { mode: "live", userId: "user-a" } as const;
  controller.configureDataSource(session);
  await controller.getReadyPromise();
  const oldTransactions = controller.getDataSource().transactions;
  assert.equal(controller.invalidateLiveSession(session.userId), false);
  assert.equal(controller.isCurrentRepository(oldTransactions), true);

  const oldWrite = assert.rejects(oldTransactions.upsert({ cat: "New category" }), /superseded/);
  assert.equal(controller.invalidateLiveSession(null), true);
  assert.equal(controller.isDataSourceReady(session), false);
  assert.equal(controller.isCurrentRepository(oldTransactions), false);
  assert.equal(controller.invalidateLiveSession(session.userId), false);
  await assert.rejects(controller.retryDataSource(), /superseded/);
  await oldWrite;
  assert.deepEqual(requests, []);

  assert.equal(controller.configureDataSource(session), true);
  await controller.getReadyPromise();
  assert.notEqual(controller.getDataSource().transactions, oldTransactions);
  assert.equal(controller.isDataSourceReady(session), true);
});

test("a write completing after sign-out does not replace newer preferences on re-login", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const storage = new Map<string, string>();
  const store = createPreferencesStore(() => ({
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => { storage.set(key, value); },
    removeItem: (key) => { storage.delete(key); },
  }));
  const finishOldWrite = deferred<boolean>();
  const accounts: Record<string, PreferenceValues> = {
    a: { accent: "mint" },
    b: { accent: "lilac" },
  };
  const write = t.mock.fn(async (_userId: string, _values: PreferenceValues) =>
    finishOldWrite.promise,
  );
  const remote = { read: async (userId: string) => accounts[userId], write };

  const stopA = startPreferencesSync("a", store, remote);
  await tick();
  store.getState().setTweak("accent", "coral");
  t.mock.timers.tick(600);
  await tick();
  assert.deepEqual(write.mock.calls[0].arguments, ["a", { accent: "coral" }]);
  stopA();

  const stopB = startPreferencesSync("b", store, remote);
  await tick();
  finishOldWrite.resolve(true);
  await tick();
  assert.deepEqual(store.getState().accounts.a.dirty, []);
  assert.equal(store.getState().tweaks.accent, "lilac");
  stopB();

  accounts.a = { accent: "yellow" };
  const restartA = startPreferencesSync("a", store, remote);
  await tick();
  assert.equal(store.getState().tweaks.accent, "yellow");
  assert.equal(write.mock.callCount(), 1);
  restartA();
});
