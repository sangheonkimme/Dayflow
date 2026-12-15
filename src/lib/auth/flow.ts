// ============================================================
// 인증 흐름 공용 경로·헬퍼 (React·Supabase 의존 없음)
// ============================================================
//
// 브라우저 화면(src/data/auth.ts, src/screens/auth), Route Handler
// (app/auth/callback), Server Action(app/(auth)/_actions.ts) 이 같이 쓴다.

/** Supabase 이메일 링크·OAuth 가 돌아오는 곳. code / token_hash 를 세션 쿠키로 바꾼다. */
export const AUTH_CALLBACK_PATH = "/auth/callback";
/** 재설정 메일 링크로 들어온 사용자가 새 비밀번호를 정하는 화면. */
export const RESET_PASSWORD_PATH = "/reset-password";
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
  return raw;
}

/**
 * 이메일 링크·OAuth 의 redirectTo 로 넘길 절대 URL.
 * next 를 생략하면 콜백이 DEFAULT_AFTER_AUTH 로 보낸다.
 */
export function authCallbackUrl(origin: string, next?: string): string {
  const qs = next ? `?next=${encodeURIComponent(next)}` : "";
  return `${origin}${AUTH_CALLBACK_PATH}${qs}`;
}

/**
 * 콜백이 실패했을 때 화면으로 넘기는 사유(`?error=`).
 * Supabase 의 영어 원문은 URL 에 싣지 않고 서버 로그에만 남긴다.
 * - link_expired: 만료·이미 사용·더 새 메일이 있음
 * - other_browser: 요청한 브라우저가 아닌 곳에서 링크를 열어 PKCE 검증값이 없음
 * - auth_failed: 그 밖의 실패
 */
export type AuthCallbackError = "link_expired" | "other_browser" | "auth_failed";

const CALLBACK_ERRORS: ReadonlySet<string> = new Set<AuthCallbackError>([
  "link_expired",
  "other_browser",
  "auth_failed",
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
    case "access_denied":
      return "link_expired";
    case "pkce_code_verifier_not_found":
      return "other_browser";
    default:
      return "auth_failed";
  }
}
