// Supabase 인증 콜백. Google OAuth · 가입 인증 메일 · 비밀번호 재설정 메일이 모두 여기로 돌아온다.
//
// - ?code=        PKCE. 요청한 브라우저의 code-verifier 쿠키로 세션을 만든다 (기본 메일 템플릿·OAuth).
// - ?token_hash=&type=  메일 템플릿을 token_hash 형식으로 바꾼 경우. 브라우저와 무관하게 동작한다.
// - ?error=&error_code= Supabase 가 링크를 거절한 경우 (만료·이미 사용).
//
// 성공하면 next(내부 경로만 허용)로, 실패하면 영어 원문 대신 사유 코드만 붙여
// 재설정 흐름은 /forgot, 그 밖은 /login 으로 보낸다.

import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_AFTER_AUTH,
  RESET_PASSWORD_PATH,
  safeNextPath,
  toAuthCallbackError,
  type AuthCallbackError,
} from "@/lib/auth/flow";

const EMAIL_OTP_TYPES: ReadonlySet<string> = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

function isEmailOtpType(v: string | null): v is EmailOtpType {
  return v !== null && EMAIL_OTP_TYPES.has(v);
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const otpType = searchParams.get("type");
  const next = safeNextPath(searchParams.get("next"), DEFAULT_AFTER_AUTH);
  const isRecovery = next === RESET_PASSWORD_PATH || otpType === "recovery";

  const fail = (reason: AuthCallbackError, detail?: string) => {
    if (detail) console.error("[auth/callback]", reason, detail);
    const to = new URL(isRecovery ? "/forgot" : "/login", origin);
    to.searchParams.set("error", reason);
    return NextResponse.redirect(to);
  };

  // Supabase 가 링크를 거절하고 돌려보낸 경우 (예: error_code=otp_expired).
  const linkError = searchParams.get("error_code") ?? searchParams.get("error");
  if (linkError && !code && !tokenHash) {
    return fail(
      toAuthCallbackError(linkError),
      searchParams.get("error_description") ?? linkError,
    );
  }

  if (!code && !tokenHash) return fail("auth_failed", "missing code");

  const supabase = await createClient();

  if (tokenHash && isEmailOtpType(otpType)) {
    const { error } = await supabase.auth.verifyOtp({
      type: otpType,
      token_hash: tokenHash,
    });
    if (error) return fail(toAuthCallbackError(error.code), error.message);
    const dest = otpType === "recovery" ? RESET_PASSWORD_PATH : next;
    return NextResponse.redirect(new URL(dest, origin));
  }

  if (!code) return fail("auth_failed", `unsupported otp type: ${otpType}`);

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return fail(toAuthCallbackError(error.code), error.message);

  return NextResponse.redirect(new URL(next, origin));
}
