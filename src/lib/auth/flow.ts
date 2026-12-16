// ============================================================
// 인증 흐름 공용 경로·헬퍼 (React·Supabase 의존 없음)
// ============================================================
//
// 브라우저 화면(src/data/auth.ts, src/screens/auth), Route Handler
// (app/auth/callback), Server Action(app/(auth)/_actions.ts) 이 같이 쓴다.

import type { EmailOtpType } from "@supabase/supabase-js";

/** Supabase 이메일 링크·OAuth 가 돌아오는 곳. code / token_hash 를 세션 쿠키로 바꾼다. */
export const AUTH_CALLBACK_PATH = "/auth/callback";
/** 재설정 메일 링크로 들어온 사용자가 새 비밀번호를 정하는 화면. */
export const RESET_PASSWORD_PATH = "/reset-password";
export const MIN_PASSWORD_LENGTH = 8;
/** 로그인 직후 기본 도착지. */
export const DEFAULT_AFTER_AUTH = "/dashboard";

/**
 * 로그인 뒤 보낼 경로. 같은 사이트의 내부 경로만 허용한다(open redirect 방지).
 * `//evil.com`, `/\evil.com` 처럼 브라우저가 외부 주소로 해석하는 값도 막는다.
 */
export function safeNextPath(
  raw: string | null | undefined,
  fallback: string = DEFAULT_AFTER_AUTH,
): string {
  if (!raw || !raw.startsWith("/")) return fallback;
  if (raw.startsWith("//") || raw.startsWith("/\\")) return fallback;
  // URL 파서가 제거하는 문자가 슬래시나 역슬래시를 가리지 못하게 한다.
  if (raw.includes("\t") || raw.includes("\n") || raw.includes("\r")) return fallback;
  // 로그인 후 랜딩은 다시 대시보드로 이동하므로 처음부터 건너뛴다.
  if (new URL(raw, "https://dayflow.invalid").pathname === "/") return fallback;
  return raw;
}

export function authLoginUrl(
  origin: string,
  next?: string | null,
  error?: AuthCallbackError,
): URL {
  const url = new URL("/login", origin);
  if (next) url.searchParams.set("next", safeNextPath(next));
  if (error) url.searchParams.set("error", error);
  return url;
}

export function authNextFromSearch(search: string): string | undefined {
  const next = new URLSearchParams(search).get("next");
  return next ? safeNextPath(next) : undefined;
}

export function authPathWithNext(path: string, next?: string): string {
  return next ? `${path}?${new URLSearchParams({ next: safeNextPath(next) })}` : path;
}

/**
 * 이메일 링크·OAuth 의 redirectTo 로 넘길 절대 URL.
 * next 를 생략하면 콜백이 DEFAULT_AFTER_AUTH 로 보낸다.
 */
export function authCallbackUrl(origin: string, next?: string): string {
  const qs = next ? `?next=${encodeURIComponent(safeNextPath(next))}` : "";
  return `${origin}${AUTH_CALLBACK_PATH}${qs}`;
}

/**
 * 콜백이 실패했을 때 화면으로 넘기는 사유(`?error=`).
 * Supabase 의 영어 원문은 URL 에 싣지 않고 서버 로그에만 남긴다.
 * - link_expired: 만료·이미 사용·더 새 메일이 있음
 * - other_browser: 요청한 브라우저가 아닌 곳에서 링크를 열어 PKCE 검증값이 없음
 * - auth_failed: 그 밖의 실패
 */
export type AuthCallbackError = "link_expired" | "other_browser" | "auth_failed" | "recovery_unavailable";

const CALLBACK_ERRORS: ReadonlySet<string> = new Set<AuthCallbackError>([
  "link_expired",
  "other_browser",
  "auth_failed",
  "recovery_unavailable",
]);

export function isAuthCallbackError(v: unknown): v is AuthCallbackError {
  return typeof v === "string" && CALLBACK_ERRORS.has(v);
}

/** Supabase 오류 코드(error_code / AuthError.code) → 화면용 사유. */
export function toAuthCallbackError(
  code: string | null | undefined,
): AuthCallbackError {
  switch (code) {
    case "otp_expired":
    case "flow_state_expired":
    case "flow_state_not_found":
    case "bad_code_verifier":
      return "link_expired";
    case "pkce_code_verifier_not_found":
      return "other_browser";
    default:
      return "auth_failed";
  }
}

const EMAIL_OTP_TYPES: ReadonlySet<string> = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

function isEmailOtpType(value: string | null): value is EmailOtpType {
  return value !== null && EMAIL_OTP_TYPES.has(value);
}

type AuthCallbackResult = {
  error: { code?: string } | null;
  data?: {
    session?: { access_token: string } | null;
    redirectType?: string | null;
  } | null;
};

interface AuthCallbackClient {
  verifyOtp(input: { type: EmailOtpType; token_hash: string }): Promise<AuthCallbackResult>;
  exchangeCodeForSession(code: string): Promise<AuthCallbackResult>;
}

export async function completeAuthCallback(
  requestUrl: URL,
  createAuthClient: () => Promise<AuthCallbackClient>,
  establishRecovery?: (accessToken: string, format: "pkce" | "otp") => AuthCallbackError | null,
): Promise<URL> {
  const { searchParams, origin } = requestUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const otpType = searchParams.get("type");
  const rawNext = searchParams.get("next");
  const next = safeNextPath(rawNext);
  const nextUrl = new URL(next, origin);
  const recoveryReturn = nextUrl.pathname === RESET_PASSWORD_PATH ? authNextFromSearch(nextUrl.search) : undefined;
  const recoveryRequested = nextUrl.pathname === RESET_PASSWORD_PATH || otpType === "recovery";

  const fail = (reason: AuthCallbackError, recovery = recoveryRequested) => {
    if (!recovery) return authLoginUrl(origin, rawNext, reason);
    const url = new URL(authPathWithNext("/forgot", recoveryReturn), origin);
    url.searchParams.set("error", reason);
    return url;
  };

  const linkError = searchParams.get("error_code") ?? searchParams.get("error");
  if (linkError && !code && !tokenHash) return fail(toAuthCallbackError(linkError));

  try {
    let result: AuthCallbackResult;
    if (tokenHash) {
      if (code || !isEmailOtpType(otpType)) return fail("auth_failed");
      const auth = await createAuthClient();
      result = await auth.verifyOtp({ type: otpType, token_hash: tokenHash });
    } else {
      if (!code) return fail("auth_failed");
      const auth = await createAuthClient();
      result = await auth.exchangeCodeForSession(code);
    }
    if (result.error) return fail(toAuthCallbackError(result.error.code));

    const verifiedRecovery = tokenHash ? otpType === "recovery" : result.data?.redirectType === "recovery";
    if (!verifiedRecovery) return recoveryRequested ? fail("auth_failed") : new URL(next, origin);
    const accessToken = result.data?.session?.access_token;
    if (!accessToken) return fail("auth_failed", true);
    const recoveryError = establishRecovery
      ? establishRecovery(accessToken, tokenHash ? "otp" : "pkce")
      : "recovery_unavailable";
    if (recoveryError) return fail(recoveryError, true);
    return new URL(authPathWithNext(RESET_PASSWORD_PATH, recoveryReturn), origin);
  } catch {
    return fail("auth_failed");
  }
}
