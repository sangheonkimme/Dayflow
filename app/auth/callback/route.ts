// Supabase 인증 콜백. Google OAuth · 가입 인증 메일 · 비밀번호 재설정 메일이 모두 여기로 돌아온다.
//
// - ?code=        PKCE. 요청한 브라우저의 code-verifier 쿠키로 세션을 만든다 (기본 메일 템플릿·OAuth).
// - ?token_hash=&type=  메일 템플릿을 token_hash 형식으로 바꾼 경우. 브라우저와 무관하게 동작한다.
// - ?error=&error_code= Supabase 가 링크를 거절한 경우 (만료·이미 사용).
//
// 성공하면 세션을 저장한 뒤 이동한다. 실패하면 재설정 흐름은 /forgot,
// 그 밖은 /login 으로 보내고 화면용 사유 코드를 전달한다.

import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { completeAuthCallback, RESET_PASSWORD_PATH } from "@/lib/auth/flow";
import {
  createRecoveryTicket,
  readRecoveryRequestTicket,
  recoveryCookieOptions,
  recoveryRequestCookieOptions,
  recoverySecret,
  recoveryVerifierCookieName,
  RECOVERY_COOKIE,
  RECOVERY_REQUEST_COOKIE,
} from "@/lib/auth/recovery";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const secure = url.protocol === "https:";
  const secret = recoverySecret();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const verifier = supabaseUrl
    ? request.cookies.get(recoveryVerifierCookieName(supabaseUrl))?.value
    : undefined;
  const signedRequest = request.cookies.get(RECOVERY_REQUEST_COOKIE)?.value;
  const recoveryRequest = readRecoveryRequestTicket(signedRequest, verifier, secret);
  let recoveryTicket: string | null = null;
  const destination = await completeAuthCallback(
    url,
    async () => (await createClient()).auth,
    (accessToken, format) => {
      if (!secret) return "recovery_unavailable";
      if (format === "pkce" && !recoveryRequest) {
        return "link_expired";
      }
      recoveryTicket = createRecoveryTicket(accessToken, secret);
      return recoveryTicket ? null : "auth_failed";
    },
  );
  if (recoveryRequest?.next && (destination.pathname === RESET_PASSWORD_PATH || destination.pathname === "/forgot")) {
    destination.searchParams.set("next", recoveryRequest.next);
  }
  const response = NextResponse.redirect(destination);
  if (recoveryTicket) {
    response.cookies.set(RECOVERY_COOKIE, recoveryTicket, recoveryCookieOptions(secure));
    if (signedRequest) {
      response.cookies.set(RECOVERY_REQUEST_COOKIE, "", { ...recoveryRequestCookieOptions(secure), maxAge: 0 });
    }
  }
  return response;
}
