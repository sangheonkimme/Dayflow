import { useState, type KeyboardEvent, type ReactNode } from "react";
import { AUTH_TEXT } from "@/screens/auth/authText";
import { EyeIcon } from "@/screens/auth/EyeIcon";
import { Field } from "@/screens/auth/Field";
import { Btn } from "@/screens/auth/Btn";
import { PasswordStrength } from "@/screens/auth/PasswordStrength";
import type { ForgotScreenProps } from "@/screens/auth/PcForgot";
import {
  useCallbackError,
  useNewPasswordForm,
  usePasswordResetRequest,
} from "@/screens/auth/useAuthForms";

// 비밀번호 재설정 (모바일). 진행 점 3개: 이메일 → 메일 확인 → 새 비밀번호.
// mode 는 PCForgot 과 같다 (request = /forgot, reset = /reset-password).
export const ForgotScreen = (props: ForgotScreenProps) =>
  props.mode === "reset" ? (
    <MobileReset {...props} />
  ) : (
    <MobileRequest {...props} />
  );

const YELLOW = "#ffd84d";

const palette = (dark: boolean) => ({
  ink: dark ? "#fff" : "#1a1814",
  mute: dark ? "rgba(255,255,255,0.6)" : "rgba(26,24,20,0.6)",
  bg: dark ? "#0e0d0a" : "#faf7f0",
});

const titleStyle = {
  fontSize: 26,
  fontWeight: 800,
  letterSpacing: "-0.025em",
  margin: "8px 0 6px",
  lineHeight: 1.2,
} as const;

// ─────────── 이메일 입력 → 메일 확인 ───────────
function MobileRequest({ lang = "ko", dark = false, onSwitch }: ForgotScreenProps) {
  const t = AUTH_TEXT[lang];
  const req = usePasswordResetRequest();
  const callbackError = useCallbackError();
  const { ink, mute } = palette(dark);
  const errorMsg =
    req.error ?? (callbackError ? t.forgotCallbackErrors[callbackError] : null);
  const step = req.sentTo ? 1 : 0;

  const onEnter = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void req.send();
    }
  };

  return (
    <Frame
      dark={dark}
      step={step}
      backLabel={step === 0 ? t.fpBackToLogin : t.back}
      onBack={step === 0 ? () => onSwitch?.("login") : req.changeEmail}
    >
      {step === 0 ? (
        <>
          <div style={{ marginTop: 20 }}>
            <IconTile dark={dark} glyph="🔑" />
            <StepLabel dark={dark}>{t.fpStep} 1/3</StepLabel>
            <h1 style={titleStyle}>{t.fpTitle}</h1>
            <p style={{ fontSize: 13, color: mute, margin: 0, lineHeight: 1.5 }}>
              {t.fpSub}
            </p>
          </div>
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
          />
          {errorMsg && <ErrorText>{errorMsg}</ErrorText>}
          <Btn kind="primary" dark={dark} disabled={!req.canSend} onClick={req.send}>
            {req.sending ? t.fpSending : `${t.fpSend} →`}
          </Btn>
          <div style={{ textAlign: "center", marginTop: "auto", paddingTop: 8 }}>
            <TextButton color={ink} onClick={() => onSwitch?.("login")}>
              ← {t.fpBackToLogin}
            </TextButton>
          </div>
        </>
      ) : (
        <>
          <div
            style={{
              marginTop: 16,
              textAlign: "center",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
            }}
          >
            <div
              aria-hidden="true"
              style={{
                width: 96,
                height: 96,
                borderRadius: 26,
                background: YELLOW,
                display: "grid",
                placeItems: "center",
                fontSize: 46,
                marginBottom: 24,
                boxShadow: "0 12px 30px rgba(255,216,77,0.4)",
              }}
            >
              📬
            </div>
            <StepLabel dark={dark}>{t.fpStep} 2/3</StepLabel>
            <h1 style={titleStyle}>{t.fpSentTitle}</h1>
            <p
              style={{
                fontSize: 13,
                color: mute,
                margin: "0 0 6px",
                lineHeight: 1.5,
                maxWidth: 300,
              }}
            >
              {t.fpSentSub}
            </p>
            <div
              style={{
                marginTop: 14,
                maxWidth: "100%",
                padding: "10px 16px",
                background: dark ? "rgba(255,255,255,0.04)" : "#fff",
                border: dark
                  ? "1px solid rgba(255,255,255,0.06)"
                  : "1px solid rgba(0,0,0,0.05)",
                borderRadius: 99,
                fontSize: 13,
                fontWeight: 600,
                color: ink,
                overflowWrap: "anywhere",
              }}
            >
              {req.sentTo}
            </div>
            <p style={{ fontSize: 13, fontWeight: 600, color: ink, margin: "14px 0 0" }}>
              {t.fpSameBrowser}
            </p>
          </div>

          {req.error && <ErrorText>{req.error}</ErrorText>}
          {req.notice && <NoticeText>{req.notice}</NoticeText>}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <Btn
              kind="ghost"
              dark={dark}
              onClick={req.resend}
              disabled={req.sending || req.resendRemaining > 0}
            >
              {req.sending
                ? t.fpSending
                : req.resendRemaining > 0
                  ? t.resendIn(req.resendRemaining)
                  : t.fpResend}
            </Btn>
            <TextButton color={mute} onClick={req.changeEmail}>
              {t.fpChangeEmail}
            </TextButton>
          </div>

          <div
            style={{
              background: dark ? "rgba(255,216,77,0.08)" : "rgba(255,216,77,0.18)",
              border: dark
                ? "1px solid rgba(255,216,77,0.18)"
                : "1px solid rgba(255,216,77,0.4)",
              borderRadius: 12,
              padding: "10px 14px",
              fontSize: 12,
              color: ink,
              lineHeight: 1.5,
            }}
          >
            {t.fpCheckSpam}
          </div>
        </>
      )}
    </Frame>
  );
}

// ─────────── 새 비밀번호 → 완료 ───────────
function MobileReset({ lang = "ko", dark = false, onSwitch, onDone }: ForgotScreenProps) {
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
    <Frame
      dark={dark}
      step={2}
      backLabel={t.fpBackToLogin}
      onBack={f.phase === "invalid" ? () => onSwitch?.("login") : undefined}
    >
      {f.phase === "checking" && (
        <p role="status" style={{ fontSize: 14, color: mute, textAlign: "center", marginTop: 40 }}>
          {t.fpChecking}
        </p>
      )}

      {f.phase === "invalid" && (
        <>
          <div style={{ marginTop: 12 }}>
            <IconTile dark={dark} glyph="⏳" />
            <h1 style={titleStyle}>{t.fpInvalidTitle}</h1>
            <p style={{ fontSize: 13, color: mute, margin: 0, lineHeight: 1.5 }}>
              {t.fpInvalidSub}
            </p>
          </div>
          <Btn kind="primary" dark={dark} onClick={() => onSwitch?.("forgot")}>
            {t.fpRequestAgain} →
          </Btn>
        </>
      )}

      {f.phase === "form" && (
        <>
          <div style={{ marginTop: 12 }}>
            <IconTile dark={dark} glyph="🔒" inverted />
            <StepLabel dark={dark}>{t.fpStep} 3/3</StepLabel>
            <h1 style={titleStyle}>{t.fpResetTitle}</h1>
            <p style={{ fontSize: 13, color: mute, margin: 0, lineHeight: 1.5 }}>
              {t.fpResetSub}
            </p>
          </div>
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
          </div>
          <div
            style={{
              background: dark ? "rgba(255,255,255,0.04)" : "#fff",
              border: dark
                ? "1px solid rgba(255,255,255,0.06)"
                : "1px solid rgba(0,0,0,0.05)",
              borderRadius: 12,
              padding: "10px 14px",
              fontSize: 12,
              color: mute,
              lineHeight: 1.4,
            }}
          >
            {t.fpSecurityTip}
          </div>
          {f.error && <ErrorText>{f.error}</ErrorText>}
          <Btn kind="primary" dark={dark} disabled={!f.canSubmit} onClick={f.submit}>
            {f.saving ? t.fpResetting : t.fpReset}
          </Btn>
        </>
      )}

      {f.phase === "done" && (
        <div
          role="status"
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
            gap: 8,
            color: ink,
          }}
        >
          <div
            aria-hidden="true"
            style={{
              width: 100,
              height: 100,
              borderRadius: "50%",
              background: "#4a8d5a",
              display: "grid",
              placeItems: "center",
              marginBottom: 16,
              boxShadow: "0 12px 30px rgba(74,141,90,0.35)",
            }}
          >
            <svg
              width="44"
              height="44"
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
          <h1 style={{ ...titleStyle, margin: 0 }}>{t.fpResetDone}</h1>
          <p style={{ fontSize: 13, color: mute, margin: "0 0 24px", lineHeight: 1.5 }}>
            {t.fpResetDoneSub}
          </p>
          <div style={{ width: "100%" }}>
            <Btn kind="primary" dark={dark} onClick={onDone}>
              {t.fpGoDashboard} →
            </Btn>
          </div>
        </div>
      )}
    </Frame>
  );
}

// ─────────── 공통 레이아웃 ───────────
function Frame({
  dark,
  step,
  backLabel,
  onBack,
  children,
}: {
  dark: boolean;
  /** 0 이메일 · 1 메일 확인 · 2 새 비밀번호 */
  step: number;
  backLabel: string;
  /** 없으면 뒤로 버튼을 숨긴다 */
  onBack?: () => void;
  children: ReactNode;
}) {
  const { ink, bg } = palette(dark);
  return (
    <div
      style={{
        minHeight: "100dvh",
        background: bg,
        padding: "44px 24px 28px",
        display: "flex",
        flexDirection: "column",
        color: ink,
        gap: 22,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            aria-label={backLabel}
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              background: "transparent",
              border: "none",
              display: "grid",
              placeItems: "center",
              cursor: "pointer",
              color: ink,
              marginLeft: -10,
            }}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
        ) : (
          <div style={{ width: 34 }} />
        )}
        <Progress dark={dark} step={step} />
        <div style={{ width: 34 }} />
      </div>
      {children}
    </div>
  );
}

function Progress({ dark, step }: { dark: boolean; step: number }) {
  const { ink } = palette(dark);
  return (
    <div style={{ display: "flex", gap: 6 }} aria-hidden="true">
      {[0, 1, 2].map((i) => {
        const active = i === Math.min(step, 2);
        const done = i < step;
        return (
          <div
            key={i}
            style={{
              width: active ? 24 : 6,
              height: 6,
              borderRadius: 99,
              background:
                active || done
                  ? ink
                  : dark
                    ? "rgba(255,255,255,0.15)"
                    : "rgba(0,0,0,0.1)",
              transition: "all 0.2s",
            }}
          />
        );
      })}
    </div>
  );
}

function IconTile({ dark, glyph, inverted }: { dark: boolean; glyph: string; inverted?: boolean }) {
  const { ink } = palette(dark);
  return (
    <div
      aria-hidden="true"
      style={{
        width: 64,
        height: 64,
        borderRadius: 18,
        background: inverted ? ink : YELLOW,
        display: "grid",
        placeItems: "center",
        marginBottom: 22,
        fontSize: 28,
      }}
    >
      {glyph}
    </div>
  );
}

function StepLabel({ dark, children }: { dark: boolean; children: ReactNode }) {
  const { mute } = palette(dark);
  return (
    <div
      style={{
        fontSize: 11,
        fontWeight: 700,
        color: mute,
        letterSpacing: "0.1em",
        textTransform: "uppercase",
      }}
    >
      {children}
    </div>
  );
}

function TextButton({
  color,
  onClick,
  children,
}: {
  color: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        fontSize: 13,
        color,
        fontWeight: 700,
        cursor: "pointer",
        textDecoration: "none",
        background: "none",
        border: "none",
        padding: "12px",
        fontFamily: "inherit",
      }}
    >
      {children}
    </button>
  );
}

function ErrorText({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      style={{ fontSize: 12, color: "#dc4c3e", textAlign: "center", lineHeight: 1.5 }}
    >
      {children}
    </div>
  );
}

function NoticeText({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      style={{ fontSize: 12, color: "#4a8d5a", textAlign: "center", lineHeight: 1.5 }}
    >
      {children}
    </div>
  );
}
