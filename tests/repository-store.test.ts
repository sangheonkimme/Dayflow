import assert from "node:assert/strict";
import test from "node:test";
import { createStore } from "../src/data/store";

test("store notifies when the error changes without replacing the data snapshot", () => {
  const store = createStore([{ id: 1 }]);
  const data = store.getSnapshot();
  const initial = store.getViewSnapshot();
  const snapshots = [initial];
  const unsubscribe = store.subscribe(() => snapshots.push(store.getViewSnapshot()));

  store.setStatus("success");
  assert.strictEqual(store.getViewSnapshot(), initial);

  const firstError = new Error("First refresh failed");
  const nextError = new Error("Retry failed");
  store.setStatus("error", firstError);
  store.setStatus("error", firstError);
  store.setStatus("error", nextError);

  assert.deepEqual(snapshots.map((snapshot) => snapshot.error), [null, firstError, nextError]);
  assert.ok(snapshots.every((snapshot) => snapshot.data === data));
  assert.strictEqual(store.getViewSnapshot(), snapshots.at(-1));

  store.setAll([{ id: 2 }]);
  assert.deepEqual(store.getViewSnapshot(), { data: [{ id: 2 }], status: "success", error: null });
  assert.notStrictEqual(store.getSnapshot(), data);

  store.reset();
  assert.deepEqual(store.getViewSnapshot(), initial);
  assert.notStrictEqual(store.getSnapshot(), data);
  unsubscribe();
});
