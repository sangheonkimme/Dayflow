"use server";

import { cookies, headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getSiteUrl } from "@/lib/site-url";
import { authErrorMessage } from "./errors";
import {
  authCallbackUrl,
  MIN_PASSWORD_LENGTH,
  RESET_PASSWORD_PATH,
} from "./flow";
import {
  createRecoveryRequestTicket,
  recoveryRequestCookieOptions,
  recoverySecret,
  recoveryVerifierCookieName,
  RECOVERY_COOKIE,
  RECOVERY_REQUEST_COOKIE,
} from "./recovery";
import { getRecoverySession } from "./recovery-session";

export async function sendPasswordRecoveryEmail(email: string, next?: string) {
  const address = email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
    return { ok: false, message: "이메일 형식을 확인해 주세요." };
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = recoverySecret();
  if (!supabaseUrl || !secret) {
    return { ok: false, message: "지금은 비밀번호 재설정을 사용할 수 없어요." };
  }

  const origin = new URL((await headers()).get("origin") ?? getSiteUrl());
  const { auth } = await createClient();
  const { error } = await auth.resetPasswordForEmail(address, {
    redirectTo: authCallbackUrl(origin.origin, RESET_PASSWORD_PATH),
  });
  if (error) return { ok: false, message: authErrorMessage(error) };

  const cookieStore = await cookies();
  const verifier = cookieStore.get(recoveryVerifierCookieName(supabaseUrl))?.value;
  if (!verifier) return { ok: false, message: "재설정 링크를 준비하지 못했어요. 다시 시도해 주세요." };
  cookieStore.set(
    RECOVERY_REQUEST_COOKIE,
    createRecoveryRequestTicket(verifier, secret, Date.now(), next),
    recoveryRequestCookieOptions(origin.protocol === "https:"),
  );

  return { ok: true };
}

export async function resetRecoveredPassword(password: string) {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { ok: false, message: `비밀번호를 ${MIN_PASSWORD_LENGTH}자 이상 적어 주세요.` };
  }
  const recovery = await getRecoverySession();
  if (!recovery) return { ok: false, expired: true };

  const { error } = await recovery.auth.updateUser({ password });
  if (error) return { ok: false, message: authErrorMessage(error) };
  recovery.cookieStore.delete({ name: RECOVERY_COOKIE, path: RESET_PASSWORD_PATH });
  return { ok: true };
}
