"use client";

// ============================================================
// 인증 화면 동작 (PC·모바일 공용)
// ============================================================
//
// 화면 파일(Pc*/Mobile*)은 모양만 다르고 상태·검증·API 호출은 여기 훅을 같이 쓴다.

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/data/auth";
import { resetRecoveredPassword } from "@/lib/auth/recovery-actions";
import {
  isAuthCallbackError,
  MIN_PASSWORD_LENGTH,
  toAuthCallbackError,
  type AuthCallbackError,
} from "@/lib/auth/flow";

export { MIN_PASSWORD_LENGTH } from "@/lib/auth/flow";
/** 재발송 버튼을 다시 누를 수 있을 때까지 (Supabase 메일 발송 제한 대비). */
const RESEND_COOLDOWN_SEC = 60;
const REMEMBER_KEY = "dayflow.rememberedEmail";
const FALLBACK_ERROR = "문제가 생겼어요. 잠시 후 다시 시도해 주세요.";

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

function readRememberedEmail() {
  try {
    return typeof window === "undefined" ? "" : (window.localStorage.getItem(REMEMBER_KEY) ?? "");
  } catch {
    return "";
  }
}

function rememberEmail(email: string | null) {
  try {
    if (email) window.localStorage.setItem(REMEMBER_KEY, email);
    else window.localStorage.removeItem(REMEMBER_KEY);
  } catch {
    // 브라우저 저장소를 사용할 수 없어도 로그인은 끝까지 진행한다.
  }
}

/**
 * /auth/callback 이 붙여 보낸 실패 사유(?error=). Supabase 가 해시(#error_code=…)로
 * 돌려보낸 경우도 읽는다. 화면은 하이드레이션 이후에만 그려지므로 window 를 바로 읽어도 된다.
 */
export function useCallbackError(): AuthCallbackError | null {
  const [code] = useState<AuthCallbackError | null>(() => {
    if (typeof window === "undefined") return null;
    const q = new URLSearchParams(window.location.search).get("error");
    if (isAuthCallbackError(q)) return q;
    const h = new URLSearchParams(window.location.hash.slice(1));
    const raw = h.get("error_code") ?? h.get("error");
    return raw ? toAuthCallbackError(raw) : null;
  });
  return code;
}

/** 재발송 쿨다운. remaining 이 0 이면 다시 보낼 수 있다. */
export function useCooldown() {
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(0);
  const remaining = Math.max(0, Math.ceil((until - now) / 1000));
  useEffect(() => {
    if (remaining <= 0) return;
    const t = setTimeout(() => setNow(Date.now()), 1000);
    return () => clearTimeout(t);
  }, [remaining, now]);
  const start = useCallback((sec: number = RESEND_COOLDOWN_SEC) => {
    const n = Date.now();
    setNow(n);
    setUntil(n + sec * 1000);
  }, []);
  return { remaining, start };
}

/** 구글 로그인 시작. 성공하면 구글로 떠나므로 pending 을 유지한다. */
export function useGoogleSignIn(next?: string) {
  const { signInWithGoogle } = useAuth();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const redirecting = useRef(false);

  // 구글 화면에서 '뒤로'로 돌아오면 bfcache 가 pending 상태 그대로 복원한다 → 버튼을 다시 살린다.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        redirecting.current = false;
        setPending(false);
      }
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  const start = async () => {
    if (redirecting.current) return;
    redirecting.current = true;
    setError(null);
    setPending(true);
    try {
      const r = await signInWithGoogle(next);
      if (r.ok) return;
      setError(r.message ?? "구글 로그인을 시작하지 못했어요.");
    } catch {
      setError("구글 로그인을 시작하지 못했어요. 잠시 후 다시 시도해 주세요.");
    }
    redirecting.current = false;
    setPending(false);
  };
  return { start, pending, error };
}

// ─────────────────────────────────────────────
// 로그인
// ─────────────────────────────────────────────
export function useLoginForm({ remember: withRemember = false } = {}) {
  const { signIn, resendSignupConfirmation } = useAuth();
  const [rememberedEmail] = useState(() => withRemember ? readRememberedEmail() : "");
  const [email, setEmail] = useState(rememberedEmail);
  const [pwd, setPwd] = useState("");
  const [remember, setRemember] = useState(!!rememberedEmail);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** 이메일 인증 전 계정 — 인증 메일 재발송 버튼을 보여 준다. */
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const cooldown = useCooldown();
  const resendPending = useRef(false);
  const submitPending = useRef(false);
  const [resending, setResending] = useState(false);
  const unconfirmed = unconfirmedEmail !== null && unconfirmedEmail === email.trim();

  const canSubmit = isEmail(email) && pwd.length > 0 && !submitting && !resending;

  const submit = async () => {
    if (!canSubmit || submitPending.current || resendPending.current) return;
    submitPending.current = true;
    setError(null);
    setNotice(null);
    setUnconfirmedEmail(null);
    setSubmitting(true);
    try {
      const r = await signIn(email.trim(), pwd);
      if (r.ok) {
        if (withRemember) rememberEmail(remember ? email.trim() : null);
        // 성공하면 라우트가 대시보드로 보낸다. 그 사이 다시 누르지 않게 submitting 유지.
        return;
      }
      setError(r.message ?? "로그인에 실패했어요.");
      if (r.code === "email_not_confirmed") setUnconfirmedEmail(email.trim());
    } catch (e) {
      console.error("[login] signIn threw", e);
      setError(FALLBACK_ERROR);
    }
    submitPending.current = false;
    setSubmitting(false);
  };

  const resendConfirmation = async () => {
    if (!unconfirmedEmail || !unconfirmed || submitPending.current || resendPending.current || cooldown.remaining > 0) return;
    resendPending.current = true;
    setResending(true);
    setError(null);
    setNotice(null);
    try {
      const r = await resendSignupConfirmation(unconfirmedEmail);
      if (r.ok) {
        setNotice("인증 메일을 다시 보냈어요. 메일의 링크를 누른 뒤 로그인해 주세요.");
        cooldown.start();
      } else {
        setError(r.message ?? FALLBACK_ERROR);
      }
    } catch {
      setError(FALLBACK_ERROR);
    } finally {
      resendPending.current = false;
      setResending(false);
    }
  };

  return {
    email,
    setEmail,
    pwd,
    setPwd,
    remember,
    setRemember,
    submitting,
    canSubmit,
    submit,
    error,
    notice,
    unconfirmed,
    resendConfirmation,
    resending,
    resendRemaining: cooldown.remaining,
  };
}

// ─────────────────────────────────────────────
// 가입
// ─────────────────────────────────────────────
export function useSignupForm() {
  const { signUp, resendSignupConfirmation } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pwd, setPwd] = useState("");
  const [agree, setAgree] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** 인증 메일을 보낸 주소. 값이 있으면 '메일 확인' 상태를 그린다. */
  const [sentTo, setSentTo] = useState<string | null>(null);
  const cooldown = useCooldown();
  const resendPending = useRef(false);
  const submitPending = useRef(false);
  const [resending, setResending] = useState(false);

  // 한 번 눌러 본 뒤부터 칸마다 무엇이 빠졌는지 보여 준다.
  const invalid = {
    name: !name.trim(),
    email: !isEmail(email),
    pwd: pwd.length < MIN_PASSWORD_LENGTH,
    agree: !agree,
  };
  const fieldErrors = {
    name: attempted && invalid.name,
    email: attempted && invalid.email,
    pwd: attempted && invalid.pwd,
    agree: attempted && invalid.agree,
  };

  const submit = async () => {
    if (submitPending.current) return;
    setAttempted(true);
    setError(null);
    if (invalid.name || invalid.email || invalid.pwd || invalid.agree) return;
    submitPending.current = true;
    setSubmitting(true);
    try {
      const r = await signUp(email.trim(), pwd, name.trim());
      if (!r.ok) {
        setError(r.message ?? "가입에 실패했어요.");
      } else if (r.needsEmailConfirmation) {
        setSentTo(email.trim());
        cooldown.start();
      } else {
        // 세션이 바로 생긴 경우: 라우트가 대시보드로 보낸다.
        return;
      }
    } catch (e) {
      console.error("[signup] signUp threw", e);
      setError(FALLBACK_ERROR);
    }
    submitPending.current = false;
    setSubmitting(false);
  };

  const resend = async () => {
    if (!sentTo || resendPending.current || cooldown.remaining > 0) return;
    resendPending.current = true;
    setResending(true);
    setError(null);
    setNotice(null);
    try {
      const r = await resendSignupConfirmation(sentTo);
      if (r.ok) {
        setNotice("메일을 다시 보냈어요.");
        cooldown.start();
      } else {
        setError(r.message ?? FALLBACK_ERROR);
      }
    } catch {
      setError(FALLBACK_ERROR);
    } finally {
      resendPending.current = false;
      setResending(false);
    }
  };

  return {
    name,
    setName,
    email,
    setEmail,
    pwd,
    setPwd,
    agree,
    setAgree,
    fieldErrors,
    submitting,
    submit,
    error,
    notice,
    sentTo,
    resend,
    resending,
    resendRemaining: cooldown.remaining,
  };
}

// ─────────────────────────────────────────────
// 비밀번호 찾기 — 재설정 메일 요청
// ─────────────────────────────────────────────
export function usePasswordResetRequest() {
  const { sendPasswordReset } = useAuth();
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** 메일을 보낸 주소. 값이 있으면 '메일 확인' 단계. */
  const [sentTo, setSentTo] = useState<string | null>(null);
  const cooldown = useCooldown();
  const delivering = useRef(false);

  const canSend = isEmail(email) && !sending;

  const deliver = async (to: string): Promise<boolean> => {
    if (delivering.current) return false;
    delivering.current = true;
    setError(null);
    setNotice(null);
    setSending(true);
    try {
      const r = await sendPasswordReset(to);
      if (!r.ok) {
        setError(r.message ?? "메일을 보내지 못했어요.");
        return false;
      }
      cooldown.start();
      return true;
    } catch (e) {
      console.error("[forgot] sendPasswordReset threw", e);
      setError(FALLBACK_ERROR);
      return false;
    } finally {
      delivering.current = false;
      setSending(false);
    }
  };

  const send = async () => {
    if (!canSend) return;
    const to = email.trim();
    if (await deliver(to)) setSentTo(to);
  };

  const resend = async () => {
    if (!sentTo || sending || cooldown.remaining > 0) return;
    if (await deliver(sentTo)) setNotice("메일을 다시 보냈어요.");
  };

  /** 주소를 잘못 적었을 때 첫 단계로. */
  const changeEmail = () => {
    setSentTo(null);
    setError(null);
    setNotice(null);
  };

  return {
    email,
    setEmail,
    sending,
    canSend,
    send,
    error,
    notice,
    sentTo,
    resend,
    resendRemaining: cooldown.remaining,
    changeEmail,
  };
}

// ─────────────────────────────────────────────
// 새 비밀번호 — 재설정 메일 링크로 들어온 세션에서
// ─────────────────────────────────────────────
export type NewPasswordPhase = "invalid" | "form" | "done";

export function useNewPasswordForm(recoveryEmail: string | null) {
  const [pwd, setPwd] = useState("");
  const [pwd2, setPwd2] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [expired, setExpired] = useState(false);
  const pending = useRef(false);

  const phase: NewPasswordPhase = done
    ? "done"
    : recoveryEmail === null || expired ? "invalid" : "form";

  const tooShort = pwd.length > 0 && pwd.length < MIN_PASSWORD_LENGTH;
  const mismatch = pwd2.length > 0 && pwd !== pwd2;
  const canSubmit =
    phase === "form" && pwd.length >= MIN_PASSWORD_LENGTH && pwd === pwd2 && !saving;

  const submit = async () => {
    if (!canSubmit || pending.current) return;
    pending.current = true;
    setError(null);
    setSaving(true);
    try {
      const r = await resetRecoveredPassword(pwd);
      if (r.ok) {
        setPwd("");
        setPwd2("");
        setDone(true);
      } else if (r.expired) setExpired(true);
      else setError(r.message ?? "비밀번호를 바꾸지 못했어요.");
    } catch (e) {
      console.error("[reset] updatePassword threw", e);
      setError(FALLBACK_ERROR);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  return {
    phase,
    /** 비밀번호 관리자가 새 비밀번호를 어느 계정에 저장할지 알도록 숨은 username 칸에 넣는다. */
    email: recoveryEmail ?? "",
    pwd,
    setPwd,
    pwd2,
    setPwd2,
    tooShort,
    mismatch,
    canSubmit,
    saving,
    submit,
    error,
  };
}
