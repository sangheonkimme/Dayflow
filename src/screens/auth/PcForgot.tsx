import { useState, type KeyboardEvent, type ReactNode } from "react";
import { BrandMark } from "@/screens/auth/BrandMark";
import { Btn } from "@/screens/auth/Btn";
import { Field } from "@/screens/auth/Field";
import { EyeIcon } from "@/screens/auth/EyeIcon";
import { PasswordStrength } from "@/screens/auth/PasswordStrength";
import { AUTH_TEXT, type AuthText } from "@/screens/auth/authText";
import type { AuthScreenProps } from "@/screens/auth/authRoute";
import {
  useCallbackError,
  useNewPasswordForm,
  usePasswordResetRequest,
} from "@/screens/auth/useAuthForms";

// 비밀번호 재설정 (PC). 4단계: 이메일 입력 → 메일 확인 → 새 비밀번호 → 완료.
// - mode="request" (/forgot): 1·2단계. 재설정 메일을 실제로 보낸다.
// - mode="reset" (/reset-password): 3·4단계. 메일 링크가 만든 세션으로 비밀번호를 바꾼다.
export interface ForgotScreenProps extends AuthScreenProps {
  mode: "request" | "reset";
  /** 재설정 완료 후 이동 (라우트가 대시보드로 보낸다) */
  onDone?: () => void;
}

export const PCForgot = (props: ForgotScreenProps) =>
  props.mode === "reset" ? <PcReset {...props} /> : <PcRequest {...props} />;

const YELLOW = "#ffd84d";

const palette = (dark: boolean) => ({
  ink: dark ? "#fff" : "#1a1814",
  mute: dark ? "rgba(255,255,255,0.6)" : "rgba(26,24,20,0.6)",
  bg: dark ? "#0e0d0a" : "#faf7f0",
});

const titleStyle = {
  fontSize: 32,
  fontWeight: 800,
  letterSpacing: "-0.025em",
  margin: "0 0 8px",
  lineHeight: 1.15,
} as const;

// ─────────── 1·2단계: 재설정 메일 요청 ───────────
function PcRequest({ lang = "ko", dark = false, onSwitch }: ForgotScreenProps) {
  const t = AUTH_TEXT[lang];
  const req = usePasswordResetRequest();
  const callbackError = useCallbackError();
  const { ink, mute } = palette(dark);
  const errorMsg =
    req.error ?? (callbackError ? t.forgotCallbackErrors[callbackError] : null);

  const onEnter = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void req.send();
    }
  };

  return (
    <Shell
      t={t}
      dark={dark}
      step={req.sentTo ? 1 : 0}
      onBackToLogin={() => onSwitch?.("login")}
    >
      {!req.sentTo ? (
        <>
          <IconTile dark={dark} glyph="🔑" />
          <h1 style={titleStyle}>{t.fpTitle}</h1>
          <p style={{ fontSize: 14, color: mute, margin: "0 0 32px", lineHeight: 1.5 }}>
            {t.fpSub}
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <Field
              label={t.email}
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              value={req.email}
              onChange={(e) => req.setEmail(e.target.value)}
              onKeyDown={onEnter}
              placeholder="you@example.com"
              dark={dark}
              autoFocus
            />
            {errorMsg && <ErrorText>{errorMsg}</ErrorText>}
            <Btn kind="primary" dark={dark} disabled={!req.canSend} onClick={req.send}>
              {req.sending ? t.fpSending : `${t.fpSend} →`}
            </Btn>
          </div>
        </>
      ) : (
        <>
          <div style={{ position: "relative", width: 80, height: 80, marginBottom: 24 }}>
            <div
              aria-hidden="true"
              style={{
                width: 80,
                height: 80,
                borderRadius: 22,
                background: YELLOW,
                display: "grid",
                placeItems: "center",
                fontSize: 38,
                boxShadow: "0 12px 30px rgba(255,216,77,0.35)",
              }}
            >
              📬
            </div>
          </div>
          <h1 style={titleStyle}>{t.fpSentTitle}</h1>
          <p style={{ fontSize: 14, color: mute, margin: "0 0 20px", lineHeight: 1.6 }}>
            {t.fpSentSub}
          </p>
          <EmailChip dark={dark} email={req.sentTo} />
          <p style={{ fontSize: 13, color: ink, fontWeight: 600, margin: "0 0 24px" }}>
            {t.fpSameBrowser}
          </p>

          {req.error && <ErrorText>{req.error}</ErrorText>}
          {req.notice && <NoticeText>{req.notice}</NoticeText>}
          <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
            <Btn
              kind="ghost"
              dark={dark}
              full={false}
              onClick={req.resend}
              disabled={req.sending || req.resendRemaining > 0}
            >
              {req.sending
                ? t.fpSending
                : req.resendRemaining > 0
                  ? t.resendIn(req.resendRemaining)
                  : t.fpResend}
            </Btn>
            <Btn kind="ghost" dark={dark} full={false} onClick={req.changeEmail}>
              {t.fpChangeEmail}
            </Btn>
          </div>

          <TipBox dark={dark}>{t.fpCheckSpam}</TipBox>
        </>
      )}
    </Shell>
  );
}

// ─────────── 3·4단계: 새 비밀번호 ───────────
function PcReset({ lang = "ko", dark = false, onSwitch, onDone }: ForgotScreenProps) {
  const t = AUTH_TEXT[lang];
  const f = useNewPasswordForm();
  const [showPwd, setShowPwd] = useState(false);
  const { ink, mute } = palette(dark);

  const onEnter = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void f.submit();
    }
  };

  return (
    <Shell
      t={t}
      dark={dark}
      step={f.phase === "done" ? 3 : 2}
      onBackToLogin={f.phase === "invalid" ? () => onSwitch?.("login") : undefined}
    >
      {f.phase === "checking" && (
        <p role="status" style={{ fontSize: 14, color: mute, textAlign: "center" }}>
          {t.fpChecking}
        </p>
      )}

      {f.phase === "invalid" && (
        <>
          <IconTile dark={dark} glyph="⏳" />
          <h1 style={titleStyle}>{t.fpInvalidTitle}</h1>
          <p style={{ fontSize: 14, color: mute, margin: "0 0 28px", lineHeight: 1.5 }}>
            {t.fpInvalidSub}
          </p>
          <Btn kind="primary" dark={dark} onClick={() => onSwitch?.("forgot")}>
            {t.fpRequestAgain} →
          </Btn>
        </>
      )}

      {f.phase === "form" && (
        <>
          <IconTile dark={dark} glyph="🔒" inverted />
          <h1 style={titleStyle}>{t.fpResetTitle}</h1>
          <p style={{ fontSize: 14, color: mute, margin: "0 0 28px", lineHeight: 1.5 }}>
            {t.fpResetSub}
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {/* 비밀번호 관리자용 계정 힌트 (보이지 않음) */}
            <input
              type="email"
              name="username"
              autoComplete="username"
              value={f.email}
              readOnly
              hidden
            />
            <div>
              <Field
                label={t.fpNewPwd}
                type={showPwd ? "text" : "password"}
                name="new-password"
                autoComplete="new-password"
                value={f.pwd}
                onChange={(e) => f.setPwd(e.target.value)}
                onKeyDown={onEnter}
                placeholder={t.pwdPlaceholder}
                hint={f.tooShort ? t.pwdTooShort : null}
                dark={dark}
                autoFocus
                rightSlot={
                  <EyeIcon
                    on={showPwd}
                    dark={dark}
                    onToggle={() => setShowPwd((s) => !s)}
                    label={showPwd ? t.hidePwd : t.showPwd}
                  />
                }
              />
              <PasswordStrength pwd={f.pwd} dark={dark} t={t} />
            </div>
            <Field
              label={t.fpNewPwd2}
              type={showPwd ? "text" : "password"}
              name="confirm-password"
              autoComplete="new-password"
              value={f.pwd2}
              onChange={(e) => f.setPwd2(e.target.value)}
              onKeyDown={onEnter}
              dark={dark}
              error={f.mismatch ? t.fpEmailNotMatch : null}
            />
            {f.error && <ErrorText>{f.error}</ErrorText>}
            <Btn kind="primary" dark={dark} disabled={!f.canSubmit} onClick={f.submit}>
              {f.saving ? t.fpResetting : t.fpReset}
            </Btn>
          </div>
        </>
      )}

      {f.phase === "done" && (
        <div role="status" style={{ textAlign: "center", padding: "40px 0", color: ink }}>
          <div
            aria-hidden="true"
            style={{
              width: 110,
              height: 110,
              borderRadius: "50%",
              background: "#4a8d5a",
              display: "grid",
              placeItems: "center",
              margin: "0 auto 24px",
              boxShadow: "0 12px 30px rgba(74,141,90,0.35)",
            }}
          >
            <svg
              width="48"
              height="48"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#fff"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h1 style={titleStyle}>{t.fpResetDone}</h1>
          <p style={{ fontSize: 14, color: mute, margin: "0 0 32px", lineHeight: 1.5 }}>
            {t.fpResetDoneSub}
          </p>
          <div style={{ maxWidth: 320, margin: "0 auto" }}>
            <Btn kind="primary" dark={dark} onClick={onDone}>
              {t.fpGoDashboard} →
            </Btn>
          </div>
        </div>
      )}
    </Shell>
  );
}

// ─────────── 공통 레이아웃 ───────────
function Shell({
  t,
  dark,
  step,
  onBackToLogin,
  children,
}: {
  t: AuthText;
  dark: boolean;
  step: number;
  /** 있으면 오른쪽 위에 '로그인으로 돌아가기' */
  onBackToLogin?: () => void;
  children: ReactNode;
}) {
  const { ink, mute, bg } = palette(dark);
  return (
    <div style={{ minHeight: "100vh", display: "flex", background: bg, color: ink }}>
      {/* Left brand panel · dark */}
      <div
        style={{
          width: 440,
          flexShrink: 0,
          background: "#1a1814",
          color: "#fff",
          padding: "48px 44px",
          display: "flex",
          flexDirection: "column",
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            top: -50,
            right: -60,
            width: 240,
            height: 240,
            borderRadius: "50%",
            background: "rgba(255,216,77,0.08)",
          }}
        />
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            bottom: -80,
            left: -40,
            width: 200,
            height: 200,
            borderRadius: "50%",
            background: "rgba(255,216,77,0.05)",
          }}
        />

        <div style={{ position: "relative" }}>
          <BrandMark size={28} dark={true} />
        </div>

        <div style={{ marginTop: 56, position: "relative" }}>
          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              color: "rgba(255,255,255,0.5)",
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              marginBottom: 12,
            }}
          >
            {t.fpEyebrow}
          </div>
          <h2
            style={{
              fontSize: 28,
              fontWeight: 800,
              letterSpacing: "-0.025em",
              margin: "0 0 12px",
              lineHeight: 1.2,
            }}
          >
            {t.fpPanelTitle}
          </h2>
          <p
            style={{
              fontSize: 13,
              margin: 0,
              color: "rgba(255,255,255,0.65)",
              lineHeight: 1.6,
            }}
          >
            {t.fpPanelSub}
          </p>
        </div>

        {/* Step indicators */}
        <ol
          style={{
            listStyle: "none",
            padding: 0,
            margin: "48px 0 0",
            display: "flex",
            flexDirection: "column",
            gap: 18,
            position: "relative",
          }}
        >
          {t.fpSteps.map((label, i) => (
            <StepDot key={label} i={i} step={step} label={label} />
          ))}
        </ol>

        <div style={{ marginTop: "auto", paddingTop: 32, position: "relative" }}>
          <div
            style={{
              background: "rgba(255,255,255,0.05)",
              border: "1px solid rgba(255,255,255,0.08)",
              borderRadius: 14,
              padding: "14px 16px",
              display: "flex",
              gap: 12,
              alignItems: "flex-start",
            }}
          >
            <div
              aria-hidden="true"
              style={{
                width: 32,
                height: 32,
                borderRadius: 10,
                background: YELLOW,
                color: "#1a1814",
                display: "grid",
                placeItems: "center",
                fontSize: 16,
                flexShrink: 0,
              }}
            >
              🛡️
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#fff", marginBottom: 2 }}>
                {t.fpSecurityTitle}
              </div>
              <div style={{ fontSize: 11, color: "rgba(255,255,255,0.6)", lineHeight: 1.5 }}>
                {t.fpSecurityTip}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right form panel */}
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          padding: "32px 64px",
          overflow: "auto",
        }}
      >
        <div style={{ display: "flex", justifyContent: "flex-end", minHeight: 20, marginBottom: 24 }}>
          {onBackToLogin && (
            <button
              type="button"
              onClick={onBackToLogin}
              style={{
                fontSize: 13,
                color: mute,
                fontWeight: 600,
                cursor: "pointer",
                textDecoration: "none",
                background: "none",
                border: "none",
                padding: 0,
              }}
            >
              ← {t.fpBackToLogin}
            </button>
          )}
        </div>

        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            maxWidth: 440,
            width: "100%",
            margin: "0 auto",
            paddingBottom: 44,
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

function StepDot({ i, step, label }: { i: number; step: number; label: string }) {
  const isCurrent = i === step;
  const isDone = i < step;
  return (
    <li
      aria-current={isCurrent ? "step" : undefined}
      style={{ display: "flex", alignItems: "center", gap: 12 }}
    >
      <div
        aria-hidden="true"
        style={{
          width: 28,
          height: 28,
          borderRadius: "50%",
          background: isDone ? "#4a8d5a" : isCurrent ? YELLOW : "rgba(255,255,255,0.12)",
          color: isDone ? "#fff" : isCurrent ? "#1a1814" : "rgba(255,255,255,0.5)",
          display: "grid",
          placeItems: "center",
          fontSize: 12,
          fontWeight: 800,
          flexShrink: 0,
          transition: "all 0.2s",
        }}
      >
        {isDone ? "✓" : i + 1}
      </div>
      <div
        style={{
          fontSize: 13,
          fontWeight: isCurrent ? 700 : 600,
          color: isCurrent
            ? "#fff"
            : isDone
              ? "rgba(255,255,255,0.85)"
              : "rgba(255,255,255,0.4)",
        }}
      >
        {label}
      </div>
    </li>
  );
}

function IconTile({ dark, glyph, inverted }: { dark: boolean; glyph: string; inverted?: boolean }) {
  const { ink } = palette(dark);
  return (
    <div
      aria-hidden="true"
      style={{
        width: 56,
        height: 56,
        borderRadius: 16,
        background: inverted ? ink : YELLOW,
        display: "grid",
        placeItems: "center",
        marginBottom: 24,
        fontSize: 26,
      }}
    >
      {glyph}
    </div>
  );
}

function EmailChip({ dark, email }: { dark: boolean; email: string }) {
  const { ink } = palette(dark);
  return (
    <div
      style={{
        display: "inline-flex",
        alignSelf: "flex-start",
        maxWidth: "100%",
        padding: "10px 16px",
        background: dark ? "rgba(255,255,255,0.04)" : "#fff",
        border: dark ? "1px solid rgba(255,255,255,0.08)" : "1px solid rgba(0,0,0,0.06)",
        borderRadius: 99,
        fontSize: 13,
        fontWeight: 600,
        color: ink,
        marginBottom: 12,
        gap: 8,
        alignItems: "center",
        overflowWrap: "anywhere",
      }}
    >
      <span
        aria-hidden="true"
        style={{ width: 8, height: 8, borderRadius: "50%", background: "#4a8d5a", flexShrink: 0 }}
      />
      {email}
    </div>
  );
}

function TipBox({ dark, children }: { dark: boolean; children: ReactNode }) {
  const { ink } = palette(dark);
  return (
    <div
      style={{
        marginTop: 24,
        background: dark ? "rgba(255,216,77,0.08)" : "rgba(255,216,77,0.18)",
        border: dark ? "1px solid rgba(255,216,77,0.18)" : "1px solid rgba(255,216,77,0.4)",
        borderRadius: 12,
        padding: "12px 16px",
        fontSize: 12,
        color: ink,
        lineHeight: 1.5,
      }}
    >
      {children}
    </div>
  );
}

function ErrorText({ children }: { children: ReactNode }) {
  return (
    <div role="alert" style={{ fontSize: 12, color: "#dc4c3e", lineHeight: 1.5 }}>
      {children}
    </div>
  );
}

function NoticeText({ children }: { children: ReactNode }) {
  return (
    <div role="status" style={{ fontSize: 12, color: "#4a8d5a", lineHeight: 1.5 }}>
      {children}
    </div>
  );
}
