// ============================================================
// useAuth — Supabase 우선, 미설정 시 localStorage mock fallback
// ============================================================
//
// - VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY 가 채워지면 실 인증.
// - 비어있으면 dev mock (localStorage) — 디자인/스타일 QA 용도.
// 두 모드 모두 동일한 AuthView 인터페이스를 노출하므로 호출부 변경 불필요.

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { authErrorMessage, type AuthErrorLike } from "@/lib/auth/errors";
import { authCallbackUrl, RESET_PASSWORD_PATH } from "@/lib/auth/flow";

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
const MOCK_KEY = "dayflow.auth.mock";

function loadMock(): AuthUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(MOCK_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

function saveMock(user: AuthUser | null) {
  if (typeof window === "undefined") return;
  try {
    if (user) window.localStorage.setItem(MOCK_KEY, JSON.stringify(user));
    else window.localStorage.removeItem(MOCK_KEY);
  } catch {
    /* quota / private mode */
  }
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
    ? authCallbackUrl(window.location.origin, next)
    : undefined;
}

export function useAuth(): AuthView {
  const [user, setUser] = useState<AuthUser | null>(() =>
    isSupabaseConfigured ? null : loadMock(),
  );
  const [status, setStatus] = useState<AuthStatus>(
    isSupabaseConfigured ? "unknown" : loadMock() ? "authed" : "guest",
  );

  // 같은 supabase auth 이벤트에 여러 hook 인스턴스가 동시에 반응하지 않도록 가드
  const mounted = useRef(true);

  // 초기 세션 복원 + onAuthStateChange 구독
  useEffect(() => {
    mounted.current = true;
    if (!supabase) return;

    const toAuthUser = (u: {
      id: string;
      email: string;
      user_metadata?: Record<string, unknown> | null;
    }): AuthUser => {
      const meta = u.user_metadata ?? {};
      const pick = (k: string) =>
        typeof meta[k] === "string" && meta[k] ? (meta[k] as string) : undefined;
      // 이름: 가입 폼 입력값(display_name) → Google(full_name/name)
      const dn = pick("display_name") ?? pick("full_name") ?? pick("name");
      // 아바타: Supabase 가 정규화한 avatar_url → Google 원본 picture
      const av = pick("avatar_url") ?? pick("picture");
      return { id: u.id, email: u.email, displayName: dn, avatarUrl: av };
    };

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted.current) return;
      const u = data.session?.user;
      if (u && u.email) {
        setUser(toAuthUser({ id: u.id, email: u.email, user_metadata: u.user_metadata }));
        setStatus("authed");
      } else {
        setStatus("guest");
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_evt, session) => {
      if (!mounted.current) return;
      const u = session?.user;
      if (u && u.email) {
        setUser(toAuthUser({ id: u.id, email: u.email, user_metadata: u.user_metadata }));
        setStatus("authed");
      } else {
        setUser(null);
        setStatus("guest");
      }
    });

    return () => {
      mounted.current = false;
      sub.subscription.unsubscribe();
    };
  }, []);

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
      saveMock(next);
      setUser(next);
      setStatus("authed");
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
      saveMock(next);
      setUser(next);
      setStatus("authed");
      return { ok: true };
    },
    [],
  );

  // ── sendPasswordReset ──
  const sendPasswordReset = useCallback(
    async (email: string): Promise<AuthResult> => {
      if (supabase) {
        // PKCE: 링크의 code 를 /auth/callback 이 세션으로 바꾼 뒤 새 비밀번호 화면으로.
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: callbackUrl(RESET_PASSWORD_PATH),
        });
        if (error) return fail(error);
        return { ok: true };
      }
      // mock: 항상 성공
      return { ok: true };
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
      const pw = password.trim();
      if (!pw) return { ok: false, message: "현재 비밀번호를 입력해 주세요." };
      if (supabase) {
        if (!user?.email)
          return { ok: false, message: "이메일 정보를 찾을 수 없어요." };
        const { error } = await supabase.auth.signInWithPassword({
          email: user.email,
          password: pw,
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
    saveMock(null);
    setUser(null);
    setStatus("guest");
    return { ok: true };
  }, []);

  // ── updateDisplayName ──
  const updateDisplayName = useCallback(
    async (name: string): Promise<AuthResult> => {
      const dn = name.trim();
      if (!dn) return { ok: false, message: "이름을 입력해 주세요." };
      if (supabase) {
        const { error } = await supabase.auth.updateUser({
          data: { display_name: dn },
        });
        if (error) return fail(error);
        // onAuthStateChange(USER_UPDATED) 가 setUser 처리.
        // profiles 테이블은 클라가 직접 sync (트리거는 INSERT 전용).
        const { data } = await supabase.auth.getUser();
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
      saveMock(next);
      setUser(next);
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
    saveMock(null);
    setUser(null);
    setStatus("guest");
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
