"use server";

// Auth Server Actions — Phase 5 도입.
// 클라이언트 useAuth().signIn/signUp/signOut 도 그대로 동작하지만, Server
// Action 은 progressive enhancement (JS off 환경) + revalidatePath 로 RSC
// 캐시 무효화를 한 번에 처리한다.
//
// 호출 패턴:
//   <form action={signInAction}>...</form>
//   const [state, action] = useActionState(signInAction, null);

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { authErrorMessage } from "@/lib/auth/errors";
import {
  authCallbackUrl,
  RESET_PASSWORD_PATH,
  safeNextPath,
} from "@/lib/auth/flow";
import { getSiteUrl } from "@/lib/site-url";

/** 메일 링크가 돌아올 origin. 요청 헤더 우선(프리뷰·로컬), 없으면 사이트 기본 URL. */
async function requestOrigin(): Promise<string> {
  const h = await headers();
  return h.get("origin") ?? getSiteUrl();
}

export interface AuthActionState {
  ok: boolean;
  message?: string;
}

export async function signInAction(
  _prev: AuthActionState | null,
  formData: FormData,
): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email.includes("@") || password.length < 1) {
    return { ok: false, message: "이메일/비밀번호를 확인해 주세요." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { ok: false, message: authErrorMessage(error) };

  revalidatePath("/", "layout");
  redirect(safeNextPath(String(formData.get("next") ?? "")));
}

export async function signUpAction(
  _prev: AuthActionState | null,
  formData: FormData,
): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!email.includes("@") || password.length < 6) {
    return {
      ok: false,
      message: "이메일과 6자 이상 비밀번호를 입력해 주세요.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: authCallbackUrl(await requestOrigin()),
      ...(name ? { data: { display_name: name } } : {}),
    },
  });
  if (error) return { ok: false, message: authErrorMessage(error) };

  revalidatePath("/", "layout");
  return { ok: true, message: "확인 메일을 보냈어요. 메일함을 확인해 주세요." };
}

export async function sendPasswordResetAction(
  _prev: AuthActionState | null,
  formData: FormData,
): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!email.includes("@")) {
    return { ok: false, message: "이메일 형식을 확인해 주세요." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: authCallbackUrl(await requestOrigin(), RESET_PASSWORD_PATH),
  });
  if (error) return { ok: false, message: authErrorMessage(error) };

  return { ok: true, message: "재설정 안내 메일을 보냈어요." };
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  // 보호 라우트 캐시 비우고 로그인으로.
  revalidatePath("/", "layout");
  redirect("/login");
}
