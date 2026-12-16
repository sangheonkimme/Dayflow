import assert from "node:assert/strict";
import test from "node:test";
import {
  createRecoveryRequestTicket,
  createRecoveryTicket,
  matchesRecoveryRequestTicket,
  matchesRecoverySession,
  readRecoveryTicket,
  readRecoveryRequestTicket,
  recoveryCookieOptions,
  recoveryRequestCookieOptions,
  recoveryVerifierCookieName,
  RECOVERY_TTL_SECONDS,
} from "@/lib/auth/recovery";

const secret = "test-only-secret";
const now = 100_000;
const session = { sub: "account-a", session_id: "recovery-session" };

test("복구 티켓은 서명한 사용자와 세션에만 유효하다", () => {
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  const ticket = createRecoveryTicket("header." + payload + ".signature", secret, now);
  assert.ok(ticket);
  const verified = readRecoveryTicket(ticket, secret, now);
  assert.deepEqual(verified, session);
  assert.ok(matchesRecoverySession(verified!, session));
  assert.equal(matchesRecoverySession(verified!, { ...session, session_id: "ordinary-login" }), false);
  assert.equal(matchesRecoverySession(verified!, { ...session, sub: "account-b" }), false);
});

test("복구 티켓은 누락, 변경, 다른 키 및 만료를 거부한다", () => {
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  const ticket = createRecoveryTicket("header." + payload + ".signature", secret, now)!;
  const replaced = (ticket[0] === "A" ? "B" : "A") + ticket.slice(1);
  assert.equal(readRecoveryTicket(undefined, secret, now), null);
  assert.equal(readRecoveryTicket(ticket, undefined, now), null);
  assert.equal(readRecoveryTicket(replaced, secret, now), null);
  assert.equal(readRecoveryTicket(ticket, "wrong-key", now), null);
  assert.equal(readRecoveryTicket(ticket, secret, now + RECOVERY_TTL_SECONDS * 1000), null);
  assert.equal(createRecoveryTicket("invalid-token", secret, now), null);
});

test("PKCE 복구 요청은 서버에서 서명한 동일한 verifier를 요구한다", () => {
  const verifier = "recovery-verifier";
  const ticket = createRecoveryRequestTicket(verifier, secret, now);
  assert.ok(matchesRecoveryRequestTicket(ticket, verifier, secret, now));
  assert.equal(matchesRecoveryRequestTicket(ticket, "oauth-verifier", secret, now), false);
  assert.equal(matchesRecoveryRequestTicket(undefined, verifier, secret, now), false);
  assert.equal(matchesRecoveryRequestTicket(ticket, undefined, secret, now), false);
  assert.equal(matchesRecoveryRequestTicket(ticket, verifier, secret, now + 60 * 60 * 1000), false);
});

test("복구 쿠키는 서버에서 읽고 해당 경로로만 전송한다", () => {
  assert.deepEqual(recoveryCookieOptions(true), {
    httpOnly: true,
    sameSite: "lax",
    secure: true,
    path: "/reset-password",
    maxAge: RECOVERY_TTL_SECONDS,
  });
  assert.equal(recoveryRequestCookieOptions(true).path, "/auth/callback");
  assert.equal(recoveryVerifierCookieName("https://my-project.supabase.co"), "sb-my-project-auth-token-code-verifier");
});

test("서명한 PKCE 요청에서만 복구 완료 후 이동 경로를 복원한다", () => {
  const next = "/dashboard/calendar?mobile=menu#detail";
  const verifier = "recovery-verifier";
  const request = createRecoveryRequestTicket(verifier, secret, now, next);
  assert.deepEqual(readRecoveryRequestTicket(request, verifier, secret, now), { next });
  assert.equal(readRecoveryRequestTicket(request, "different", secret, now), null);
  const badPath = createRecoveryRequestTicket(verifier, secret, now, "//other.test/");
  assert.deepEqual(readRecoveryRequestTicket(badPath, verifier, secret, now), { next: "/dashboard" });
});
