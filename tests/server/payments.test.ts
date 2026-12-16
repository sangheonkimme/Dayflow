import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { createLemonSqueezyCheckout } from "@/lib/payments/lemonsqueezy";
import { POST as webhook } from "../../app/api/webhooks/lemonsqueezy/route";
import { POST as checkout } from "../../app/api/checkout/route";

// 이 테스트 파일은 별도 Node 프로세스에서 실행한다. 요청은 전부 로컬 응답으로 교체한다.
const secret = "local-test-only";
const env = {
  LEMONSQUEEZY_TEST_MODE: "0",
  NEXT_PUBLIC_SUPABASE_URL: "https://db.invalid",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "test",
  SUPABASE_SERVICE_ROLE_KEY: "test-service",
  LEMONSQUEEZY_API_KEY: "local-test",
  LEMONSQUEEZY_STORE_ID: "11",
  LEMONSQUEEZY_VARIANT_ID: "21",
  LEMONSQUEEZY_VARIANT_ID_YEARLY: "22",
  LEMONSQUEEZY_WEBHOOK_SECRET: secret,
};
test.beforeEach(() => { Object.assign(process.env, env); });
const opts = { userId: "user-a", redirectUrl: "https://dayflow.invalid/dashboard?upgraded=1" };

test("데모에서는 인증 클라이언트를 생성하기 전에 결제 준비 중으로 응답한다", async () => {
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  const res = await checkout(new Request("https://dayflow.invalid/api/checkout", { method: "POST" }));
  assert.equal(res.status, 501);
});

test("연간 상품이 없거나 월간과 동일하면 API를 호출하지 않는다", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.error());
  for (const id of ["", "21"]) {
    process.env.LEMONSQUEEZY_VARIANT_ID_YEARLY = id;
    assert.deepEqual(await createLemonSqueezyCheckout({ ...opts, billing: "year" }),
      { ok: false, reason: "not_configured" });
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test("선택한 상품 하나와 사용자 식별자를 체크아웃에 전달한다", async (t) => {
  const url = "https://checkout.invalid/demo";
  const bodies: string[] = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    bodies.push(String(init.body));
    return Response.json({ data: { attributes: { url, test_mode: false } } });
  });
  for (const billing of ["month", "year"] as const) {
    const id = billing === "month" ? 21 : 22;
    assert.deepEqual(await createLemonSqueezyCheckout({ ...opts, billing }), { ok: true, url });
    const { data } = JSON.parse(bodies.pop()!);
    assert.equal(data.relationships.variant.data.id, String(id));
    assert.deepEqual(data.attributes.product_options.enabled_variants, [id]);
    assert.equal(data.attributes.checkout_data.custom.user_id, opts.userId);
  }
});

test("결제사 연결 실패와 잘못된 응답을 API 오류로 반환한다", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response("not JSON"));
  const order = { ...opts, billing: "month" as const };
  assert.deepEqual(await createLemonSqueezyCheckout(order), { ok: false, reason: "api_error" });
  fetch.mock.mockImplementation(async () => { throw new Error("offline"); });
  assert.deepEqual(await createLemonSqueezyCheckout(order), { ok: false, reason: "api_error" });
});

function event(status: string, attrs: Record<string, unknown> = {}, name = "subscription_updated",
               type = "subscriptions") {
  const body = JSON.stringify({
    meta: { event_name: name, custom_data: { user_id: opts.userId } },
    data: { type, attributes: {
      status, test_mode: false, store_id: 11, variant_id: 22, updated_at: "2026-12-15T01:00:00Z", ...attrs,
    } },
  });
  return new Request("https://dayflow.invalid/api/webhooks/lemonsqueezy", {
    method: "POST", body,
    headers: { "x-signature": createHmac("sha256", secret).update(body).digest("hex") },
  });
}

test("청구서, 다른 상품, 알 수 없는 상태는 플랜을 바꾸지 않는다", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json([]));
  for (const req of [
    event("paid", {}, "subscription_payment_success", "subscription-invoices"),
    event("active", { variant_id: 99 }),
    event("active", { store_id: 99 }),
    event("unknown"),
  ]) assert.equal((await webhook(req)).status, 200);
  assert.equal(fetch.mock.callCount(), 0);
});

test("구독 취소 유예 기간과 만료를 구분하고 중복 이벤트를 한 번만 적용한다", async (t) => {
  const seen = new Set<string>();
  const plans: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
    const path = new URL(input);
    const body = JSON.parse(String(init.body));
    if (path.pathname.endsWith("/webhook_events")) {
      if (seen.has(body.event_id)) return Response.json({ code: "23505" }, { status: 409 });
      seen.add(body.event_id);
      return new Response(null, { status: 201 });
    }
    assert.equal(path.searchParams.get("id"), "eq.user-a");
    assert.match(path.searchParams.get("or") ?? "", /plan_updated_at.lte.2026/);
    plans.push(body.plan);
    return Response.json([{ id: opts.userId }]);
  });
  const grace = { ends_at: "2099-01-01T00:00:00Z" };
  for (const req of [event("active"), event("cancelled", grace), event("cancelled", grace),
    event("expired", { updated_at: "2026-12-16T00:00:00Z" })]) {
    assert.equal((await webhook(req)).status, 200);
  }
  assert.deepEqual(plans, ["pro", "pro", "free"]);
});

test("플랜 저장 실패 시 선점을 해제해 다음 전송에서 다시 처리한다", async (t) => {
  const methods: string[] = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    methods.push(String(init.method));
    if (init.method === "PATCH") return Response.json({ code: "db_error" }, { status: 400 });
    return new Response(null, { status: 204 });
  });
  assert.equal((await webhook(event("active"))).status, 500);
  assert.deepEqual(methods, ["POST", "PATCH", "DELETE"]);
});

test("플랜을 갱신할 수 없으면 체크아웃과 웹훅 처리 모두 보류한다", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.error());
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  assert.deepEqual(await createLemonSqueezyCheckout({ ...opts, billing: "month" }),
    { ok: false, reason: "not_configured" });
  assert.equal((await webhook(event("active"))).status, 503);
  assert.equal(fetch.mock.callCount(), 0);
});

test("설정한 상품의 결제 완료 주문만 Pro로 반영한다", async (t) => {
  const plans: string[] = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    if (init.method === "PATCH") plans.push(JSON.parse(String(init.body)).plan);
    return Response.json([{ id: opts.userId }]);
  });
  for (const [status, variant] of [["pending", 21], ["paid", 99], ["paid", 21]] as const) {
    const req = event(status, { first_order_item: { variant_id: variant } }, "order_created", "orders");
    assert.equal((await webhook(req)).status, 200);
  }
  assert.deepEqual(plans, ["pro"]);
});

test("테스트 결제와 운영 결제를 분리하고 예상과 다른 체크아웃 응답을 거부한다", async (t) => {
  const checkout = { ...opts, billing: "month" as const };
  const url = "https://checkout.invalid/demo";
  process.env.LEMONSQUEEZY_TEST_MODE = "1";
  const fetch = t.mock.method(globalThis, "fetch", async (_input: string, init: RequestInit) => {
    assert.equal(JSON.parse(String(init.body)).data.attributes.test_mode, true);
    return Response.json({ data: { attributes: { url, test_mode: true } } });
  });
  assert.deepEqual(await createLemonSqueezyCheckout(checkout), { ok: true, url });
  for (const attributes of [
    { url, test_mode: false },
    { url: "http://checkout.invalid", test_mode: true },
    { url: "invalid", test_mode: true },
    { url },
  ]) {
    fetch.mock.mockImplementation(async () => Response.json({ data: { attributes } }));
    assert.deepEqual(await createLemonSqueezyCheckout(checkout), { ok: false, reason: "api_error" });
  }
  process.env.LEMONSQUEEZY_TEST_MODE = "typo";
  assert.deepEqual(await createLemonSqueezyCheckout(checkout), { ok: false, reason: "not_configured" });
});

test("모드가 다르거나 발생 시각이 불명확한 웹훅은 DB를 변경하지 않는다", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json([]));
  const mismatch = await webhook(event("active", { test_mode: true }));
  assert.equal((await mismatch.json()).ignored, true);
  for (const updated_at of [undefined, "invalid", "2026-02-30T13:00:00Z", "2026-12-16T10:00:00"]) {
    assert.equal((await webhook(event("expired", { updated_at }))).status, 400);
  }
  assert.equal((await webhook(event("active", { test_mode: undefined }))).status, 400);
  const invalid = event("active");
  invalid.headers.append("x-signature", "invalid");
  assert.equal((await webhook(invalid)).status, 401);
  assert.equal(fetch.mock.callCount(), 0);
});

test("중복 확인 저장소가 응답하지 않으면 재전송을 요청한다", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ code: "PGRST205" }, { status: 404 }));
  assert.equal((await webhook(event("active"))).status, 503);
  assert.equal(fetch.mock.callCount(), 1);
});

test("이전 이벤트의 조건부 갱신이 0행이면 현재 플랜을 유지한다", async (t) => {
  const methods: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
    methods.push(String(init.method));
    if (init.method === "POST") return new Response(null, { status: 201 });
    if (init.method === "PATCH") {
      const url = new URL(input);
      assert.equal(url.searchParams.get("or"), "(plan_updated_at.is.null,plan_updated_at.lte.2026-12-15T01:00:00.123Z)");
      return Response.json([]);
    }
    return Response.json([{ id: opts.userId }]);
  });
  const response = await webhook(event("active", { updated_at: "2026-12-15T10:00:00.123000+09:00" }));
  assert.equal(response.status, 200);
  assert.deepEqual(methods, ["POST", "PATCH", "GET"]);
});
