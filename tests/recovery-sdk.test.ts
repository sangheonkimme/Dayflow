import assert from "node:assert/strict";
import test from "node:test";
import { createServerClient } from "@supabase/ssr";
import { completeAuthCallback, RESET_PASSWORD_PATH } from "@/lib/auth/flow";
import {
  createRecoveryRequestTicket,
  createRecoveryTicket,
  matchesRecoveryRequestTicket,
  readRecoveryTicket,
  recoveryVerifierCookieName,
} from "@/lib/auth/recovery";

test("Supabase SSR의 메일 요청 쿠키를 다음 요청에서 읽고 복구 세션으로 전환한다", async () => {
  const url = "https://local-project.invalid";
  const secret = "only-for-this-test";
  const jar = new Map<string, string>();
  const identity = { sub: "account-a", session_id: "session-a" };
  const claims = Buffer.from(JSON.stringify(identity)).toString("base64url");
  const calls: string[] = [];
  const client = () => createServerClient(url, "local-anon", {
    cookies: {
      getAll: () => Array.from(jar, ([name, value]) => ({ name, value })),
      setAll: (changes) => {
        for (const { name, value } of changes) {
          if (value) jar.set(name, value);
          else jar.delete(name);
        }
      },
    },
    global: {
      fetch: async (input) => {
        const path = new URL(String(input)).pathname;
        calls.push(path);
        if (path === "/auth/v1/recover") return Response.json({});
        assert.equal(path, "/auth/v1/token");
        return Response.json({
          access_token: "header." + claims + ".signature",
          refresh_token: "local-refresh",
          token_type: "bearer",
          expires_in: 3600,
          user: { id: identity.sub, email: "test@example.invalid" },
        });
      },
    },
  });

  const { error } = await client().auth.resetPasswordForEmail("test@example.invalid");
  assert.equal(error, null);
  const key = recoveryVerifierCookieName(url);
  const verifier = jar.get(key);
  assert.ok(verifier);
  const requestTicket = createRecoveryRequestTicket(verifier, secret);
  const snapshot = jar.get(key);
  const destination = await completeAuthCallback(
    new URL("https://dayflow.invalid/auth/callback?code=local"),
    async () => client().auth,
    (token, format) => {
      assert.equal(format, "pkce");
      assert.ok(matchesRecoveryRequestTicket(requestTicket, snapshot, secret));
      const ticket = createRecoveryTicket(token, secret);
      assert.deepEqual(readRecoveryTicket(ticket!, secret), identity);
      return null;
    },
  );
  assert.equal(destination.pathname, RESET_PASSWORD_PATH);
  assert.deepEqual(calls, ["/auth/v1/recover", "/auth/v1/token"]);
  assert.equal(jar.has(key), false);
});
