// ============================================================
// Supabase Auth 오류 → 한국어 안내 (React 의존 없음)
// ============================================================
//
// 브라우저 훅(src/data/auth.ts)과 Server Action 이 같이 쓴다.
// 영어 원문은 사용자에게 보여 주지 않는다. 모르는 오류는 일반 안내로 바꾸고
// 원문은 호출부가 console 로 남긴다.

export interface AuthErrorLike {
  message?: string;
  code?: string;
  status?: number;
}

const GENERIC = "문제가 생겼어요. 잠시 후 다시 시도해 주세요.";

const BY_CODE: Record<string, string> = {
  invalid_credentials: "이메일 또는 비밀번호가 올바르지 않아요.",
  email_not_confirmed: "아직 이메일 인증을 마치지 않았어요. 받은 메일의 링크를 눌러 주세요.",
  user_already_exists: "이미 가입된 이메일이에요. 로그인하거나 비밀번호 찾기를 이용해 주세요.",
  email_exists: "이미 가입된 이메일이에요. 로그인하거나 비밀번호 찾기를 이용해 주세요.",
  weak_password: "더 안전한 비밀번호가 필요해요. 길게, 영문·숫자·기호를 섞어 주세요.",
  same_password: "지금 쓰는 비밀번호와 달라야 해요.",
  over_email_send_rate_limit: "메일을 너무 자주 요청했어요. 잠시 후 다시 시도해 주세요.",
  over_request_rate_limit: "요청이 너무 많아요. 잠시 후 다시 시도해 주세요.",
  email_address_invalid: "이메일 주소를 확인해 주세요.",
  email_address_not_authorized: "이 이메일 주소로는 메일을 보낼 수 없어요.",
  signup_disabled: "지금은 새 가입을 받지 않아요.",
  email_provider_disabled: "지금은 이메일 가입을 쓸 수 없어요. 구글로 계속해 주세요.",
  provider_disabled: "지금은 이 로그인 방식을 쓸 수 없어요.",
  user_banned: "이용이 제한된 계정이에요.",
  session_not_found: "로그인이 만료됐어요. 다시 로그인해 주세요.",
  session_expired: "로그인이 만료됐어요. 다시 로그인해 주세요.",
  otp_expired: "링크가 만료됐어요. 다시 요청해 주세요.",
  reauthentication_needed: "보안을 위해 다시 로그인한 뒤 바꿔 주세요.",
  captcha_failed: "보안 확인에 실패했어요. 다시 시도해 주세요.",
  request_timeout: "응답이 늦어요. 잠시 후 다시 시도해 주세요.",
};

/** code 가 없는 오래된 응답·네트워크 오류는 원문으로 판별한다. */
function byMessage(raw: string): string | null {
  const m = raw.toLowerCase();
  if (m.includes("invalid login credentials")) return BY_CODE.invalid_credentials;
  if (m.includes("email not confirmed")) return BY_CODE.email_not_confirmed;
  if (m.includes("already registered")) return BY_CODE.user_already_exists;
  if (m.includes("should be different")) return BY_CODE.same_password;
  if (m.includes("password should") || m.includes("password is known"))
    return "비밀번호가 너무 짧거나 쉬워요. 8자 이상으로 정해 주세요.";
  if (m.includes("rate limit")) return BY_CODE.over_request_rate_limit;
  if (m.includes("auth session missing")) return "로그인 정보가 없어요. 링크를 다시 열거나 다시 로그인해 주세요.";
  if (m.includes("fetch") || m.includes("network"))
    return "네트워크 연결을 확인해 주세요.";
  return null;
}

export function authErrorMessage(err: AuthErrorLike | null | undefined): string {
  if (!err) return GENERIC;
  if (err.code && BY_CODE[err.code]) return BY_CODE[err.code];
  return byMessage(err.message ?? "") ?? GENERIC;
}
