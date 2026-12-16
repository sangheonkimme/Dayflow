import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { POST as receiveWebhook } from "../../app/api/webhooks/lemonsqueezy/route";
import { requirePlanRow, type PlanTier } from "@/data/plan/types";
import type { Database } from "@/data/source/db.types";
import { startCheckout } from "@/lib/payments/checkout-client";
import { createCheckoutHandler } from "@/lib/payments/checkout-handler";
import { createLemonSqueezyCheckout } from "@/lib/payments/lemonsqueezy";

const site = "https://dayflow.invalid";
const database = "https://db.invalid";
const returnUrl = `${site}/dashboard?upgraded=1`;
const checkoutUrl = "https://dayflow.lemonsqueezy.com/checkout/buy/local";
const userId = "account-a";
const eventTime = "2026-12-16T00:02:00.000Z";
const secret = "local-only";

test("starts checkout, waits for the signed webhook after return, and updates the plan", async (t) => {
  Object.assign(process.env, {
    NEXT_PUBLIC_SUPABASE_URL: database,
    SUPABASE_SERVICE_ROLE_KEY: "local-service-key",
    LEMONSQUEEZY_API_KEY: "local-provider-key",
    LEMONSQUEEZY_STORE_ID: "11",
    LEMONSQUEEZY_VARIANT_ID: "21",
    LEMONSQUEEZY_VARIANT_ID_YEARLY: "22",
    LEMONSQUEEZY_WEBHOOK_SECRET: secret,
    LEMONSQUEEZY_TEST_MODE: "1",
  });
  let profile: { plan: PlanTier; plan_updated_at: string | null } = {
    plan: "free",
    plan_updated_at: null,
  };
  const handleCheckout = createCheckoutHandler({
    loadAccount: async () => ({ userId, tier: profile.plan }),
    getRedirectUrl: () => returnUrl,
    createCheckout: createLemonSqueezyCheckout,
  });

  let providerCalls = 0;
  const events = new Set<string>();
  const transfers: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input, site);
    const request = new Request(url, init);
    if (url.href === `${site}/api/checkout`) return handleCheckout(request);

    if (url.href === "https://api.lemonsqueezy.com/v1/checkouts") {
      providerCalls++;
      const { data } = await request.json();
      assert.equal(data.attributes.checkout_data.custom.user_id, userId);
      assert.equal(data.attributes.product_options.redirect_url, returnUrl);
      assert.equal(data.relationships.variant.data.id, "22");
      return Response.json({ data: { attributes: { url: checkoutUrl, test_mode: true } } });
    }

    assert.equal(url.origin, database);
    if (url.pathname === "/rest/v1/webhook_events" && request.method === "POST") {
      const body = await request.json();
      assert.equal(body.provider, "lemonsqueezy");
      assert.ok(!events.has(body.event_id));
      events.add(body.event_id);
      return new Response(null, { status: 201 });
    }

    assert.equal(url.pathname, "/rest/v1/profiles");
    assert.equal(url.searchParams.get("id"), `eq.${userId}`);
    if (request.method === "PATCH") {
      assert.match(url.searchParams.get("or") ?? "", /plan_updated_at\.lte/);
      profile = await request.json();
      transfers.push(profile.plan);
      return Response.json([{ id: userId }]);
    }
    assert.equal(request.method, "GET");
    return Response.json([profile]);
  });

  assert.deepEqual(await startCheckout("year"), { ok: true, url: checkoutUrl });
  const supabase = createClient<Database>(database, "local-anon-key", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const readPlan = async () => {
    const { data, error } = await supabase
      .from("profiles")
      .select("plan, plan_updated_at")
      .eq("id", userId)
      .maybeSingle();
    if (error) throw error;
    return requirePlanRow(data);
  };
  assert.deepEqual(await readPlan(), { tier: "free", updatedAt: null });

  const body = JSON.stringify({
    meta: { event_name: "subscription_created", custom_data: { user_id: userId } },
    data: {
      type: "subscriptions",
      attributes: {
        store_id: 11, variant_id: 22, status: "active", updated_at: eventTime, test_mode: true,
      },
    },
  });
  const webhook = await receiveWebhook(new Request(`${site}/api/webhooks/lemonsqueezy`, {
    method: "POST",
    body,
    headers: { "x-signature": createHmac("sha256", secret).update(body).digest("hex") },
  }));
  assert.equal(webhook.status, 200);
  assert.deepEqual(transfers, ["pro"]);

  assert.deepEqual(await readPlan(), { tier: "pro", updatedAt: eventTime });
  assert.deepEqual(await startCheckout("year"), { ok: false, status: 409, reason: "already_pro" });
  assert.equal(providerCalls, 1);
});
