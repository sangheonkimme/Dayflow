import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { createDataSourceController } from "@/data/source";
import type { Database } from "@/data/source/db.types";
import { createMockSource } from "@/data/source/mock";
import { createSupabaseSource } from "@/data/source/supabase";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test("a configured live source requires a user", async () => {
  const controller = createDataSourceController(async () => {
    assert.fail("the live source should not start as a guest");
  });

  await assert.rejects(controller.getReadyPromise(), /authenticated user/);
  assert.throws(controller.getDataSource, /not ready/);
});

test("a live repository failure prevents access until a fresh initialization succeeds", async () => {
  const requests: URL[] = [];
  let failNotes = true;
  const client = createClient<Database>("https://dayflow-test.invalid", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (input) => {
        const url = new URL(input instanceof Request ? input.url : input);
        requests.push(url);
        if (url.pathname === "/rest/v1/notes" && failNotes) {
          return Response.json({ message: "Notes unavailable" }, { status: 400 });
        }
        return Response.json([]);
      },
    },
  });
  const controller = createDataSourceController((userId, assertActive) =>
    createSupabaseSource(client, userId, assertActive),
  );
  const live = { mode: "live", userId: "user-a" } as const;
  controller.configureDataSource(live);

  const failed = controller.getReadyPromise();
  assert.equal(controller.getReadyPromise(), failed);
  assert.throws(controller.getDataSource, /not ready/);
  await assert.rejects(failed, { message: "Notes unavailable" });
  assert.equal(controller.isDataSourceReady(live), false);
  assert.throws(controller.getDataSource, /not ready/);

  failNotes = false;
  const retried = controller.retryDataSource();
  assert.notEqual(retried, failed);
  assert.equal(controller.retryDataSource(), retried);
  await retried;

  assert.equal(controller.isDataSourceReady(live), true);
  assert.equal(controller.getDataSource().transactions.store.getStatus(), "success");
  assert.equal(controller.getDataSource().memos.store.getStatus(), "success");
  assert.equal(requests.filter(({ pathname }) => pathname === "/rest/v1/notes").length, 2);
  assert.ok(requests.every((url) => url.searchParams.get("user_id") === "eq.user-a"));

  const oldRepo = controller.getDataSource().transactions;
  const requestsBeforeSignOut = requests.length;
  controller.configureDataSource({ mode: "live", userId: null });
  assert.equal(controller.isCurrentRepository(oldRepo), false);
  await assert.rejects(oldRepo.upsert({ cat: "식비" }), /superseded/);
  await assert.rejects(oldRepo.remove("txn"), /superseded/);
  assert.equal(requests.length, requestsBeforeSignOut);
});

test("a stalled initial read is aborted so the dashboard can retry with a fresh source", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const readStarted = deferred();
  const readAborted = deferred();
  let stallNotes = true;
  const client = createClient<Database>("https://dayflow-test.invalid", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (input, options) => {
        const request = new Request(input, options);
        if (new URL(request.url).pathname === "/rest/v1/notes" && stallNotes) {
          readStarted.resolve();
          await new Promise<never>((_, reject) => {
            request.signal.addEventListener("abort", () => {
              readAborted.resolve();
              reject(request.signal.reason);
            }, { once: true });
          });
        }
        return Response.json([]);
      },
    },
  });
  const controller = createDataSourceController(
    (userId, assertActive, signal) => createSupabaseSource(client, userId, assertActive, signal),
    100,
  );
  const live = { mode: "live", userId: "user-a" } as const;
  controller.configureDataSource(live);

  const failure = assert.rejects(controller.getReadyPromise(), /timed out/);
  await readStarted.promise;
  t.mock.timers.tick(100);
  await Promise.all([failure, readAborted.promise]);
  assert.equal(controller.isDataSourceReady(live), false);
  assert.throws(controller.getDataSource, /not ready/);

  stallNotes = false;
  await controller.retryDataSource();
  assert.equal(controller.isDataSourceReady(live), true);
  t.mock.timers.tick(100);
  await controller.getDataSource().memos.init();
});

test("a superseded initialization cannot publish after sign-out and re-login", async () => {
  const started = deferred();
  const finish = deferred();
  const oldSource = createMockSource({ seed: true });
  const newSource = createMockSource({ seed: false });
  let calls = 0;
  const controller = createDataSourceController(async () => {
    if (++calls === 1) {
      return {
        ...oldSource,
        events: {
          ...oldSource.events,
          init: async () => {
            started.resolve();
            await finish.promise;
          },
        },
      };
    }
    return newSource;
  });
  const live = { mode: "live", userId: "same-user" } as const;
  controller.configureDataSource(live);

  const oldResult = assert.rejects(controller.getReadyPromise(), /superseded/);
  await started.promise;
  assert.throws(controller.getDataSource, /not ready/);
  controller.configureDataSource({ mode: "live", userId: null });
  controller.configureDataSource(live);
  await controller.getReadyPromise();
  assert.equal(controller.getDataSource(), newSource);

  finish.resolve();
  await oldResult;
  assert.equal(controller.getDataSource(), newSource);
});

test("demo mode keeps seeded data and the unconfigured live fallback stays writable", async () => {
  const controller = createDataSourceController();
  controller.configureDataSource({ mode: "mock", userId: null });
  await controller.getReadyPromise();
  assert.ok(controller.getDataSource().transactions.store.getSnapshot().length > 0);

  controller.configureDataSource({ mode: "live", userId: "mock-user" });
  await controller.getReadyPromise();
  const { events } = controller.getDataSource();
  assert.deepEqual(events.store.getSnapshot(), []);
  const saved = await events.upsert({ title: "Local event" });
  assert.equal(events.store.getSnapshot()[0], saved);
});

test("a category preload failure does not expose an in-memory writer", async () => {
  const controller = createDataSourceController(async () => {
    throw new Error("categories unavailable");
  });
  controller.configureDataSource({ mode: "live", userId: "user-b" });
  await assert.rejects(controller.getReadyPromise(), /categories unavailable/);
  assert.throws(controller.getDataSource, /not ready/);
});
