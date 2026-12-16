import assert from "node:assert/strict";
import test from "node:test";
import { QueryClient } from "@tanstack/react-query";
import type { UserPlan } from "@/data/plan/types";
import { refreshPlanAfterCheckout } from "@/lib/payments/checkout-return";
import { queryKeys } from "@/server/keys";

const free: UserPlan = { tier: "free", updatedAt: null };
const pro: UserPlan = { tier: "pro", updatedAt: "2026-12-16T00:00:00.000Z" };
const settlePromises = () => new Promise<void>((resolve) => setImmediate(resolve));

test("updates the plan cache after checkout even when the dashboard has no plan observer", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const client = new QueryClient();
  const fetchPlan = t.mock.fn(async () => free);
  const settled = t.mock.fn();
  const stop = refreshPlanAfterCheckout(client, fetchPlan, settled);
  await settlePromises();

  assert.deepEqual(client.getQueryData(queryKeys.userPlan), free);
  assert.equal(client.getQueryCache().find({ queryKey: queryKeys.userPlan })?.getObserversCount(), 0);

  fetchPlan.mock.mockImplementationOnce(async () => { throw new Error("temporary failure"); });
  t.mock.timers.tick(2000);
  await settlePromises();
  assert.equal(settled.mock.callCount(), 0);

  fetchPlan.mock.mockImplementation(async () => pro);
  t.mock.timers.tick(3000);
  await settlePromises();
  assert.deepEqual(client.getQueryData(queryKeys.userPlan), pro);
  assert.equal(settled.mock.callCount(), 1);

  t.mock.timers.tick(30000);
  await settlePromises();
  assert.equal(fetchPlan.mock.callCount(), 3);
  stop();
  client.clear();
});

test("cleans up polling when leaving the return screen and finishes after the last retry", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const client = new QueryClient();
  const fetchPlan = t.mock.fn(async () => free);
  const settled = t.mock.fn();
  let stop = refreshPlanAfterCheckout(client, fetchPlan, settled);
  stop();
  t.mock.timers.tick(30000);
  await settlePromises();
  assert.equal(fetchPlan.mock.callCount(), 1);
  assert.equal(settled.mock.callCount(), 0);

  stop = refreshPlanAfterCheckout(client, fetchPlan, settled);
  await settlePromises();
  for (const delay of [2000, 3000, 5000, 10000, 10000]) {
    t.mock.timers.tick(delay);
    await settlePromises();
  }
  assert.equal(fetchPlan.mock.callCount(), 7);
  assert.equal(settled.mock.callCount(), 1);
  assert.deepEqual(client.getQueryData(queryKeys.userPlan), free);
  stop();
  client.clear();
});
