import assert from "node:assert/strict";
import test from "node:test";
import { requirePlanRow } from "@/data/plan/types";
import { startCheckout } from "@/lib/payments/checkout-client";
import { createCheckoutHandler } from "@/lib/payments/checkout-handler";

const origin = "https://dayflow.invalid";
const redirectUrl = origin + "/dashboard?upgraded=1";
const checkoutUrl = "https://dayflow.lemonsqueezy.com/checkout/buy/test";
const free = { userId: "account-1", email: "local@example.invalid", tier: "free" as const };

function request(body = JSON.stringify({ billing: "month" }), headers?: HeadersInit) {
  return new Request(origin + "/api/checkout", {
    method: "POST",
    body,
    headers: headers ?? { "content-type": "application/json; charset=utf-8", origin },
  });
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test("rejects invalid and cross-origin checkout requests before looking up the account", async () => {
  const handle = createCheckoutHandler({
    getRedirectUrl: () => redirectUrl,
    loadAccount: async () => assert.fail("unexpected account lookup"),
    createCheckout: async () => assert.fail("unexpected checkout request"),
  });

  const crossOrigin = await handle(request(undefined, {
    origin: "https://another.invalid",
    "content-type": "application/json",
  }));
  assert.equal(crossOrigin.status, 403);
  assert.equal((await handle(request(undefined, { "content-type": "text/plain" }))).status, 415);

  for (const body of ["", "not JSON", "null", "[{\"billing\":\"year\"}]", "{}", '{"billing":"week"}']) {
    const response = await handle(request(body));
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: "invalid_billing" });
  }
});

test("only authenticated accounts with a known free plan can start checkout", async () => {
  const handle = (loadAccount: Parameters<typeof createCheckoutHandler>[0]["loadAccount"]) =>
    createCheckoutHandler({
      getRedirectUrl: () => redirectUrl,
      loadAccount,
      createCheckout: async () => assert.fail("unexpected checkout request"),
    });

  assert.equal((await handle(async () => null)(request())).status, 401);

  const pro = await handle(async () => ({ ...free, tier: "pro" }))(request());
  assert.equal(pro.status, 409);
  assert.deepEqual(await pro.json(), { error: "already_pro" });

  for (const recordedPlan of [null, { plan: "unknown" }]) {
    const result = await handle(async () => ({ ...free, tier: requirePlanRow(recordedPlan).tier }))(request());
    assert.equal(result.status, 503);
    assert.deepEqual(await result.json(), { error: "plan_unavailable" });
  }
});

test("uses authenticated account details and merges only matching pending checkouts", async () => {
  const { promise: requested, resolve: markRequested } = deferred();
  const { promise: complete, resolve: finish } = deferred();
  const { promise: checked, resolve: markChecked } = deferred();

  let calls = 0;
  let accountChecks = 0;
  let returnTo = redirectUrl;
  const handle = createCheckoutHandler({
    getRedirectUrl: () => returnTo,
    loadAccount: async () => {
      if (++accountChecks === 2) markChecked();
      return free;
    },
    createCheckout: async (data) => {
      calls++;
      markRequested();
      assert.deepEqual(data, { userId: free.userId, email: free.email, billing: "month", redirectUrl });
      await complete;
      return { ok: true, url: checkoutUrl };
    },
  });

  const initial = handle(request(JSON.stringify({
    billing: "month",
    userId: "untrusted",
    email: "untrusted",
    redirectUrl: "untrusted",
  })));
  await requested;
  const duplicate = handle(request());
  await checked;
  const otherBilling = await handle(request(JSON.stringify({ billing: "year" })));
  assert.equal(otherBilling.status, 409);
  assert.deepEqual(await otherBilling.json(), { error: "checkout_in_progress" });

  returnTo = origin + "/another-return";
  const otherReturnUrl = await handle(request());
  assert.equal(otherReturnUrl.status, 409);

  finish();
  for (const result of await Promise.all([initial, duplicate])) {
    assert.equal(result.status, 200);
    assert.deepEqual(await result.json(), { url: checkoutUrl });
  }
  assert.equal(calls, 1);
});

test("can retry a checkout after a failed provider request", async () => {
  let calls = 0;
  const handle = createCheckoutHandler({
    getRedirectUrl: () => redirectUrl,
    loadAccount: async () => free,
    createCheckout: async () => {
      if (++calls === 1) throw new Error("provider offline");
      return { ok: true, url: checkoutUrl };
    },
  });

  const failed = await handle(request());
  assert.equal(failed.status, 502);
  assert.deepEqual(await failed.json(), { error: "api_error" });
  assert.equal((await handle(request())).status, 200);
});

test("does not navigate to an invalid checkout URL returned to the client", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ url: "javascript:alert(1)" }));
  assert.deepEqual(await startCheckout("month"), { ok: false, status: 200, reason: "no_url" });
  fetch.mock.mockImplementation(async () => Response.json({ url: checkoutUrl }));
  assert.deepEqual(await startCheckout("year"), { ok: true, url: checkoutUrl });
});
