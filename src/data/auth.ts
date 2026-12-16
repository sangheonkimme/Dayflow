// ============================================================
// useAuth — Supabase 우선, 미설정 시 localStorage mock fallback
// ============================================================
//
// - VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY 가 채워지면 실 인증.
// - 비어있으면 dev mock (localStorage) — 디자인/스타일 QA 용도.
// 두 모드 모두 동일한 AuthView 인터페이스를 노출하므로 호출부 변경 불필요.

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { authErrorMessage, type AuthErrorLike } from "@/lib/auth/errors";
import { authCallbackUrl, authNextFromSearch } from "@/lib/auth/flow";
import { createMockAuthSession, MOCK_AUTH_KEY } from "@/lib/auth/mock-session";
import { sendPasswordRecoveryEmail } from "@/lib/auth/recovery-actions";

export interface AuthUser {
  id: string;
  email: string;
  displayName?: string;
  avatarUrl?: string;
}

export type AuthStatus = "unknown" | "authed" | "guest";

export interface AuthView {
  user: AuthUser | null;
  status: AuthStatus;
  /** 사용자 행동 결과: 다음 화면을 어디로 보낼지 알려준다. */
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (
    email: string,
    password: string,
    displayName?: string,
  ) => Promise<AuthResult>;
  /** OAuth (Google). 성공 시 provider 로 리다이렉트되므로 호출 시점엔 return 후 화면 떠남.
   *  실패면 AuthResult 로 반환. */
  signInWithGoogle: (next?: string) => Promise<AuthResult>;
  /** 재설정 메일 발송. 링크는 /auth/callback 을 거쳐 /reset-password 로 돌아온다. */
  sendPasswordReset: (email: string) => Promise<AuthResult>;
  /** 가입 인증 메일 재발송 (메일을 못 받았거나 링크가 만료된 경우). */
  resendSignupConfirmation: (email: string) => Promise<AuthResult>;
  /** 로그인 세션에서 비밀번호 변경. */
  updatePassword: (newPassword: string) => Promise<AuthResult>;
  /** 현재 비밀번호로 본인 재인증(비번 변경·탈퇴 등 민감 작업 전 게이트). */
  reauthenticate: (password: string) => Promise<AuthResult>;
  /** 회원 탈퇴 — Edge Function 으로 auth.users 삭제(FK cascade). 성공 시 로그아웃. */
  deleteAccount: () => Promise<AuthResult>;
  signOut: () => Promise<void>;
  updateDisplayName: (name: string) => Promise<AuthResult>;
}

export interface AuthResult {
  ok: boolean;
  /** 실패 시 사용자 메시지(한국어). */
  message?: string;
  /** 실패 시 Supabase 오류 코드 (화면 분기용 — 예: email_not_confirmed 면 인증 메일 재발송 버튼). */
  code?: string;
  /** 가입 시 이메일 확인 필요한 경우. */
  needsEmailConfirmation?: boolean;
}

// ─────────────────────────────────────────────
// localStorage mock (dev fallback)
// ─────────────────────────────────────────────
const mockAuth = createMockAuthSession(() => window.localStorage);
const getServerMockUser = () => undefined;

if (typeof window !== "undefined" && !isSupabaseConfigured) {
  window.addEventListener("storage", (event) => {
    if (event.key === MOCK_AUTH_KEY || event.key === null) mockAuth.syncFromStorage();
  });
}

// ─────────────────────────────────────────────
// 실패 결과 (한국어 메시지 + 코드). 원문은 콘솔에만 남긴다.
// ─────────────────────────────────────────────
function fail(error: AuthErrorLike): AuthResult {
  if (process.env.NODE_ENV !== "production") {
    console.warn("[auth]", error.code ?? "", error.message ?? "");
  }
  return { ok: false, message: authErrorMessage(error), code: error.code };
}

/** 이메일 링크가 돌아올 콜백 URL (브라우저 origin 기준). */
function callbackUrl(next?: string): string | undefined {
  return typeof window !== "undefined"
    ? authCallbackUrl(window.location.origin, next ?? authNextFromSearch(window.location.search))
    : undefined;
}

export function useAuth(onSessionUser?: (userId: string | null) => void): AuthView {
  const mockUser = useSyncExternalStore<AuthUser | null | undefined>(
    mockAuth.subscribe,
    isSupabaseConfigured ? getServerMockUser : mockAuth.getSnapshot,
    getServerMockUser,
  );
  const [liveUser, setLiveUser] = useState<AuthUser | null>();
  const sessionUser = isSupabaseConfigured ? liveUser : mockUser;
  const user = sessionUser ?? null;
  const status: AuthStatus = sessionUser === undefined ? "unknown" : user ? "authed" : "guest";

  useEffect(() => {
    if (!supabase) return;

    let receivedEvent = false;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // Supabase sends the persisted session once as INITIAL_SESSION.
      if (event === "INITIAL_SESSION" && receivedEvent) return;
      receivedEvent = true;
      const current = session?.user;
      onSessionUser?.(current?.email ? current.id : null);
      if (!current?.email) {
        setLiveUser(null);
        return;
      }
      const meta = current.user_metadata ?? {};
      const textField = (key: string) => {
        const value = meta[key];
        return typeof value === "string" && value ? value : undefined;
      };
      setLiveUser({
        id: current.id,
        email: current.email,
        displayName: textField("display_name") ?? textField("full_name") ?? textField("name"),
        avatarUrl: textField("avatar_url") ?? textField("picture"),
      });
    });

    return () => data.subscription.unsubscribe();
  }, [onSessionUser]);

  // ── signIn ──
  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthResult> => {
      if (supabase) {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) return fail(error);
        return { ok: true };
      }
      // mock fallback
      const next: AuthUser = { id: "mock-user", email };
      mockAuth.setUser(next);
      return { ok: true };
    },
    [],
  );

  // ── signUp ──
  const signUp = useCallback(
    async (
      email: string,
      password: string,
      displayName?: string,
    ): Promise<AuthResult> => {
      const dn = displayName?.trim() || undefined;
      if (supabase) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            // 인증 메일 링크 → /auth/callback 이 세션을 만들고 바로 대시보드로.
            // (지정하지 않으면 Supabase Site URL 인 랜딩으로 돌아와 code 가 버려진다.)
            emailRedirectTo: callbackUrl(),
            ...(dn ? { data: { display_name: dn } } : {}),
          },
        });
        if (error) return fail(error);
        // 이메일 인증을 켠 프로젝트는 이미 가입된 주소에도 성공을 돌려준다(계정 노출 방지).
        // 이때 identities 가 빈 배열이라, 메일만 기다리게 두지 않고 바로 안내한다.
        if (data.user && data.user.identities?.length === 0) {
          return fail({ code: "user_already_exists" });
        }
        // confirm 이메일이 필요한 경우 session 이 null
        if (!data.session) {
          return { ok: true, needsEmailConfirmation: true };
        }
        return { ok: true };
      }
      // mock: 즉시 로그인 처리
      const next: AuthUser = { id: "mock-user", email, displayName: dn };
      mockAuth.setUser(next);
      return { ok: true };
    },
    [],
  );

  // ── sendPasswordReset ──
  const sendPasswordReset = useCallback(
    async (email: string): Promise<AuthResult> => {
      if (supabase) {
        try {
          return await sendPasswordRecoveryEmail(email, authNextFromSearch(window.location.search));
        } catch {
          return { ok: false, message: "재설정 메일을 보내지 못했어요. 다시 시도해 주세요." };
        }
      }
      return { ok: false, message: "지금은 비밀번호 재설정을 사용할 수 없어요." };
    },
    [],
  );

  // ── resendSignupConfirmation ──
  const resendSignupConfirmation = useCallback(
    async (email: string): Promise<AuthResult> => {
      if (supabase) {
        const { error } = await supabase.auth.resend({
          type: "signup",
          email,
          options: { emailRedirectTo: callbackUrl() },
        });
        if (error) return fail(error);
        return { ok: true };
      }
      return { ok: true };
    },
    [],
  );

  // ── updatePassword ──
  const updatePassword = useCallback(
    async (newPassword: string): Promise<AuthResult> => {
      // 앞뒤 공백도 비밀번호의 일부 — 가입·로그인과 같게 자르지 않는다.
      if (newPassword.length < 6)
        return { ok: false, message: "비밀번호는 6자 이상이어야 해요." };
      if (supabase) {
        const { error } = await supabase.auth.updateUser({
          password: newPassword,
        });
        if (error) return fail(error);
        return { ok: true };
      }
      // mock: 로그인 상태에서만 성공 처리(실제 저장 없음)
      if (!user) return { ok: false, message: "로그인 정보를 찾을 수 없어요." };
      return { ok: true };
    },
    [user],
  );

  // ── reauthenticate ──
  // 현재 비밀번호로 재로그인해 본인을 확인한다(같은 세션 갱신 — 안전).
  // OAuth 전용 사용자는 비밀번호가 없어 실패한다(상위 UI 에서 안내).
  const reauthenticate = useCallback(
    async (password: string): Promise<AuthResult> => {
      if (!password) return { ok: false, message: "현재 비밀번호를 입력해 주세요." };
      if (supabase) {
        if (!user?.email)
          return { ok: false, message: "이메일 정보를 찾을 수 없어요." };
        const { error } = await supabase.auth.signInWithPassword({
          email: user.email,
          password,
        });
        if (error)
          return { ok: false, message: "현재 비밀번호가 올바르지 않아요." };
        return { ok: true };
      }
      // mock: 로그인 상태면 통과
      if (!user) return { ok: false, message: "로그인 정보를 찾을 수 없어요." };
      return { ok: true };
    },
    [user],
  );

  // ── deleteAccount ──
  const deleteAccount = useCallback(async (): Promise<AuthResult> => {
    if (supabase) {
      const { data, error } = await supabase.functions.invoke<{
        ok?: boolean;
        error?: string;
      }>("delete-account", { method: "POST" });
      if (error)
        return {
          ok: false,
          message: "탈퇴 처리에 실패했어요. 잠시 후 다시 시도해주세요.",
        };
      if (data?.error)
        return { ok: false, message: "탈퇴 처리 중 오류가 발생했어요." };
      await supabase.auth.signOut();
      return { ok: true };
    }
    // mock: 즉시 로그아웃 처리
    mockAuth.setUser(null);
    return { ok: true };
  }, []);

  // ── updateDisplayName ──
  const updateDisplayName = useCallback(
    async (name: string): Promise<AuthResult> => {
      const dn = name.trim();
      if (!dn) return { ok: false, message: "이름을 입력해 주세요." };
      if (supabase) {
        const { data, error } = await supabase.auth.updateUser({
          data: { display_name: dn },
        });
        if (error) return fail(error);
        // onAuthStateChange(USER_UPDATED) 가 setUser 처리.
        // profiles 테이블은 클라가 직접 sync (트리거는 INSERT 전용).
        const uid = data.user?.id;
        if (uid) {
          await supabase
            .from("profiles")
            .update({ display_name: dn })
            .eq("id", uid);
        }
        return { ok: true };
      }
      // mock
      if (!user) return { ok: false, message: "로그인 정보를 찾을 수 없어요." };
      const next: AuthUser = { ...user, displayName: dn };
      mockAuth.setUser(next);
      return { ok: true };
    },
    [user],
  );

  // ── signInWithGoogle ──
  // OAuth 는 브라우저를 리다이렉트시키므로 성공 시 코드 흐름은 여기서 멈춤.
  // 실패(설정 미비, 네트워크)면 AuthResult 로 반환해 호출부가 토스트 띄울 수 있게.
  const signInWithGoogle = useCallback(
    async (next?: string): Promise<AuthResult> => {
      if (!supabase) {
        return {
          ok: false,
          message: "Supabase 가 설정되지 않았어요. (.env 확인)",
        };
      }
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackUrl(next),
          queryParams: { prompt: "select_account" },
        },
      });
      if (error) return fail(error);
      return { ok: true };
    },
    [],
  );

  // ── signOut ──
  const signOut = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut();
      // onAuthStateChange 가 나머지 처리
      return;
    }
    mockAuth.setUser(null);
  }, []);

  return {
    user,
    status,
    signIn,
    signUp,
    signInWithGoogle,
    sendPasswordReset,
    resendSignupConfirmation,
    updatePassword,
    reauthenticate,
    deleteAccount,
    signOut,
    updateDisplayName,
  };
}
