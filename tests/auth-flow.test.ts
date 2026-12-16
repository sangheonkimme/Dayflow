import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { NextRequest } from "next/server";
import { proxy } from "../proxy";
import {
  authCallbackUrl,
  authLoginUrl,
  authNextFromSearch,
  authPathWithNext,
  completeAuthCallback,
  DEFAULT_AFTER_AUTH,
  RESET_PASSWORD_PATH,
  safeNextPath,
} from "@/lib/auth/flow";
import { mobileLocation } from "@/screens/mobile/navigation";

const ORIGIN = "https://dayflow.test";

function configureProxy(t: TestContext) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  t.after(() => {
    if (url === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = url;
    if (key === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = key;
  });
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.test";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-key";
  const fetch = t.mock.method(globalThis, "fetch", () => {
    throw new Error("Unexpected network call");
  });

  return fetch;
}

test("Google 인증 코드가 루트로 돌아와도 랜딩 대신 서버 콜백에서 한 번만 교환한다", async (t) => {
  const fetch = configureProxy(t);
  const exchangeCodeForSession = t.mock.fn(async () => ({ error: null }));
  for (const next of [null, "/", "/dashboard/memo?id=42#detail"]) {
    const url = new URL("/?code=google-code&utm_source=test", ORIGIN);
    if (next) url.searchParams.set("next", next);
    const response = await proxy(new NextRequest(url, {
      headers: { cookie: "sb-supabase-auth-token-code-verifier=test-verifier" },
    }));
    assert.equal(response.status, 307);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const callback = new URL(response.headers.get("location")!);
    assert.equal(callback.origin, ORIGIN);
    assert.equal(callback.pathname, "/auth/callback");
    assert.equal(callback.searchParams.has("utm_source"), false);
    const target = await completeAuthCallback(callback, async () => ({
      exchangeCodeForSession, verifyOtp: async () => assert.fail("unexpected OTP"),
    }));
    assert.equal(target.href, new URL(next && next !== "/" ? next : DEFAULT_AFTER_AUTH, ORIGIN).href);
    assert.equal(target.searchParams.has("code"), false);
  }
  assert.deepEqual(exchangeCodeForSession.mock.calls.map((call) => call.arguments), [
    ["google-code"], ["google-code"], ["google-code"],
  ]);
  assert.equal(fetch.mock.callCount(), 0);
});

test("일반 랜딩 방문과 Google 인증 취소를 구분한다", async (t) => {
  const fetch = configureProxy(t);
  const landing = await proxy(new NextRequest(ORIGIN + "/?utm_source=test"));
  assert.equal(landing.headers.get("location"), null);
  const cancel = await proxy(new NextRequest(ORIGIN + "/?error=access_denied&error_description=private"));
  assert.equal(cancel.headers.get("location"), ORIGIN + "/auth/callback?error=access_denied");
  assert.equal(fetch.mock.callCount(), 0);
});

test("a protected mobile deep link survives login and the OAuth callback", async (t) => {
  const fetch = configureProxy(t);
  const target = "/dashboard/settings?tab=appearance&upgraded=1";
  const request = new NextRequest(new URL(target, ORIGIN));
  const response = await proxy(request);
  const login = new URL(response.headers.get("location")!);
  assert.equal(response.status, 307);
  assert.equal(login.pathname, "/login");
  assert.equal(login.searchParams.get("next"), target);
  assert.equal(fetch.mock.callCount(), 0);

  const callback = new URL(authCallbackUrl(ORIGIN, safeNextPath(login.searchParams.get("next"))));
  callback.searchParams.set("code", "test-oauth-code");
  const exchangeCodeForSession = t.mock.fn(async () => ({ error: null }));
  const verifyOtp = t.mock.fn(async () => ({ error: null }));
  const destination = await completeAuthCallback(callback, async () => ({
    exchangeCodeForSession,
    verifyOtp,
  }));

  assert.equal(destination.href, request.url);
  assert.equal(exchangeCodeForSession.mock.callCount(), 1);
  assert.deepEqual(exchangeCodeForSession.mock.calls[0].arguments, ["test-oauth-code"]);
  assert.equal(verifyOtp.mock.callCount(), 0);
  assert.equal(mobileLocation(destination.pathname, destination.searchParams).stackTop, "theme");
});

test("a client-side login redirect preserves dashboard query and anchor", () => {
  const target = "/dashboard/calendar?mobile=menu#selected";
  const login = authLoginUrl(ORIGIN, target);
  assert.equal(login.searchParams.get("next"), target);
});

test("an OAuth exchange failure retains the dashboard route for retry", async () => {
  const target = "/dashboard/calendar?mobile=menu";
  const callback = new URL(authCallbackUrl(ORIGIN, target));
  callback.searchParams.set("code", "test-oauth-code");
  const destination = await completeAuthCallback(callback, async () => ({
    exchangeCodeForSession: async () => ({
      error: { code: "pkce_code_verifier_not_found", message: "Private provider diagnostics" },
    }),
    verifyOtp: async () => ({ error: null }),
  }));

  assert.equal(destination.href, authLoginUrl(ORIGIN, target, "other_browser").href);
});

test("canceling Google login returns to login with the original target", async () => {
  const target = "/dashboard/calendar?mobile=menu";
  const callback = new URL(authCallbackUrl(ORIGIN, target));
  callback.searchParams.set("error", "access_denied");
  const destination = await completeAuthCallback(callback, async () => {
    throw new Error("canceling OAuth should not exchange a code");
  });

  assert.equal(destination.href, authLoginUrl(ORIGIN, target, "auth_failed").href);
});

test("PKCE recovery uses the password reset screen even without a return path", async (t) => {
  const exchangeCodeForSession = t.mock.fn(async () => ({
    error: null, data: { redirectType: "recovery", session: { access_token: "verified-access-token" } },
  }));
  const establishRecovery = t.mock.fn(() => null);
  const callback = new URL("/auth/callback?code=test-recovery-code", ORIGIN);
  const destination = await completeAuthCallback(callback, async () => ({
    exchangeCodeForSession,
    verifyOtp: async () => ({ error: null }),
  }), establishRecovery);

  assert.equal(destination.pathname, RESET_PASSWORD_PATH);
  assert.deepEqual(exchangeCodeForSession.mock.calls[0].arguments, ["test-recovery-code"]);
  assert.deepEqual(establishRecovery.mock.calls[0].arguments, ["verified-access-token", "pkce"]);
});

test("recovery tokens route to reset while an expired link routes to forgot", async (t) => {
  const verifyOtp = t.mock.fn(async () => ({ error: null, data: { session: { access_token: "verified-access-token" } } }));
  const establishRecovery = t.mock.fn(() => null);
  const callback = new URL("/auth/callback?type=recovery&token_hash=test-token", ORIGIN);
  callback.searchParams.set("next", "/dashboard/memo");
  const destination = await completeAuthCallback(callback, async () => ({
    exchangeCodeForSession: async () => ({ error: null }),
    verifyOtp,
  }), establishRecovery);

  assert.equal(destination.pathname, RESET_PASSWORD_PATH);
  assert.deepEqual(verifyOtp.mock.calls[0].arguments, [{ type: "recovery", token_hash: "test-token" }]);
  assert.deepEqual(establishRecovery.mock.calls[0].arguments, ["verified-access-token", "otp"]);

  const expired = new URL(authCallbackUrl(ORIGIN, RESET_PASSWORD_PATH));
  expired.searchParams.set("error_code", "otp_expired");
  expired.searchParams.set("error_description", "Private provider diagnostics");
  const failed = await completeAuthCallback(expired, async () => {
    throw new Error("Expired links should stop before creating the auth client");
  });
  assert.equal(failed.href, new URL("/forgot?error=link_expired", ORIGIN).href);
});

test("recovery navigation hints do not grant reset access to a normal callback", async () => {
  const auth = async () => ({
    exchangeCodeForSession: async () => ({ error: null, data: { session: { access_token: "normal-session" } } }),
    verifyOtp: async () => ({ error: null, data: { session: { access_token: "normal-session" } } }),
  });
  const unexpectedRecovery = () => assert.fail("a normal session must not receive recovery context");
  for (const query of [
    "type=recovery&code=test-oauth-code",
    "type=signup&token_hash=test-token&next=%2Freset-password",
    "code=test-oauth-code&next=%2Freset-password",
  ]) {
    const destination = await completeAuthCallback(new URL("/auth/callback?" + query, ORIGIN), auth, unexpectedRecovery);
    assert.equal(destination.href, new URL("/forgot?error=auth_failed", ORIGIN).href);
  }
});

test("a recovery callback requires a verified session and an established recovery context", async () => {
  const callback = new URL("/auth/callback?type=recovery&token_hash=test-token", ORIGIN);
  const normalExchange = async () => ({ error: null });
  const missingSession = await completeAuthCallback(callback, async () => ({
    exchangeCodeForSession: normalExchange,
    verifyOtp: normalExchange,
  }), () => assert.fail("a callback without a session must not receive recovery context"));
  assert.equal(missingSession.pathname, "/forgot");
  assert.equal(missingSession.searchParams.get("error"), "auth_failed");

  const missingConfiguration = await completeAuthCallback(callback, async () => ({
    exchangeCodeForSession: normalExchange,
    verifyOtp: async () => ({ error: null, data: { session: { access_token: "verified-access-token" } } }),
  }), () => "recovery_unavailable");
  assert.equal(missingConfiguration.pathname, "/forgot");
  assert.equal(missingConfiguration.searchParams.get("error"), "recovery_unavailable");
});

test("auth keeps return paths on the current site", async () => {
  assert.equal(safeNextPath("https://other.test/"), DEFAULT_AFTER_AUTH);
  assert.equal(safeNextPath("//other.test/"), DEFAULT_AFTER_AUTH);
  const callback = new URL("/auth/callback?code=test-oauth-code", ORIGIN);
  callback.searchParams.set("next", "//other.test/");
  const destination = await completeAuthCallback(callback, async () => ({
    exchangeCodeForSession: async () => ({ error: null }),
    verifyOtp: async () => ({ error: null }),
  }));
  assert.equal(destination.href, new URL(DEFAULT_AFTER_AUTH, ORIGIN).href);
});

test("가입과 비밀번호 찾기로 전환해도 원래 화면을 기억한다", () => {
  const next = "/dashboard/calendar?mobile=menu#detail";
  const login = authLoginUrl(ORIGIN, next);
  let target = authNextFromSearch(login.search);

  for (const page of ["/signup", "/forgot", "/login"]) {
    const url = new URL(authPathWithNext(page, target), ORIGIN);
    assert.equal(url.pathname, page);
    target = authNextFromSearch(url.search);
    assert.equal(target, next);
  }
  assert.equal(authNextFromSearch("?next=%2F%2Fother.test"), DEFAULT_AFTER_AUTH);
});
