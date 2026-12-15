import { useState, type KeyboardEvent } from "react";
import { AUTH_TEXT } from "@/screens/auth/authText";
import { EyeIcon } from "@/screens/auth/EyeIcon";
import { BrandMark } from "@/screens/auth/BrandMark";
import { Field } from "@/screens/auth/Field";
import { Btn } from "@/screens/auth/Btn";
import { GoogleIcon } from "@/screens/auth/GoogleIcon";
import type { AuthScreenProps } from "@/screens/auth/authRoute";
import {
  useCallbackError,
  useGoogleSignIn,
  useLoginForm,
} from "@/screens/auth/useAuthForms";

export const LoginScreen = ({
  lang = "ko",
  dark = false,
  onSwitch,
  next,
}: AuthScreenProps & { next?: string }) => {
  const t = AUTH_TEXT[lang];
  const form = useLoginForm();
  const google = useGoogleSignIn(next);
  const callbackError = useCallbackError();
  const [showPwd, setShowPwd] = useState(false);
  const ink = dark ? "#fff" : "#1a1814";
  const mute = dark ? "rgba(255,255,255,0.6)" : "rgba(26,24,20,0.6)";
  const subtle = dark ? "rgba(255,255,255,0.45)" : "rgba(26,24,20,0.45)";
  const errorMsg =
    form.error ??
    google.error ??
    (callbackError ? t.loginCallbackErrors[callbackError] : null);

  const onEnter = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void form.submit();
    }
  };

  return (
    <div
      style={{
        minHeight: "100dvh",
        background: dark ? "#0e0d0a" : "#faf7f0",
        padding: "48px 24px 32px",
        display: "flex",
        flexDirection: "column",
        gap: 28,
        color: ink,
      }}
    >
      <div style={{ display: "flex", justifyContent: "center", marginTop: 12 }}>
        <BrandMark dark={dark} size={32} />
      </div>
      <div style={{ textAlign: "center" }}>
        <h1
          style={{
            fontSize: 26,
            fontWeight: 800,
            letterSpacing: "-0.02em",
            margin: "8px 0 8px",
          }}
        >
          {t.loginTitle}
        </h1>
        <p style={{ fontSize: 13, color: mute, margin: 0, lineHeight: 1.5 }}>
          {t.loginSub}
        </p>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <Field
          label={t.email}
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          value={form.email}
          onChange={(e) => form.setEmail(e.target.value)}
          onKeyDown={onEnter}
          placeholder="you@example.com"
          dark={dark}
        />
        <Field
          label={t.password}
          type={showPwd ? "text" : "password"}
          name="password"
          autoComplete="current-password"
          value={form.pwd}
          onChange={(e) => form.setPwd(e.target.value)}
          onKeyDown={onEnter}
          placeholder="••••••••"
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
        <div style={{ textAlign: "right", marginTop: -4 }}>
          <button
            type="button"
            onClick={() => onSwitch?.("forgot")}
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: mute,
              textDecoration: "none",
              cursor: "pointer",
              background: "none",
              border: "none",
              padding: "8px 0",
            }}
          >
            {t.forgot}
          </button>
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {errorMsg && (
          <div
            role="alert"
            style={{
              fontSize: 12,
              color: "#dc4c3e",
              textAlign: "center",
              marginBottom: 4,
              lineHeight: 1.5,
            }}
          >
            {errorMsg}
            {form.unconfirmed && (
              <div style={{ marginTop: 6 }}>
                <button
                  type="button"
                  onClick={form.resendConfirmation}
                  disabled={form.resendRemaining > 0}
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: ink,
                    background: "none",
                    border: "none",
                    padding: "6px 0",
                    textDecoration: "underline",
                    opacity: form.resendRemaining > 0 ? 0.5 : 1,
                  }}
                >
                  {form.resendRemaining > 0
                    ? t.resendIn(form.resendRemaining)
                    : t.resendConfirm}
                </button>
              </div>
            )}
          </div>
        )}
        {form.notice && (
          <div
            role="status"
            style={{
              fontSize: 12,
              color: "#4a8d5a",
              textAlign: "center",
              marginBottom: 4,
              lineHeight: 1.5,
            }}
          >
            {form.notice}
          </div>
        )}
        <Btn
          kind="primary"
          dark={dark}
          onClick={form.submit}
          disabled={!form.canSubmit || google.pending}
        >
          {form.submitting ? t.signingIn : t.signin}
        </Btn>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            margin: "4px 0",
          }}
        >
          <div
            style={{
              flex: 1,
              height: 1,
              background: dark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.08)",
            }}
          />
          <span
            style={{
              fontSize: 11,
              color: subtle,
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
            }}
          >
            {t.or}
          </span>
          <div
            style={{
              flex: 1,
              height: 1,
              background: dark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.08)",
            }}
          />
        </div>
        <Btn
          kind="google"
          dark={dark}
          disabled={google.pending || form.submitting}
          onClick={google.start}
        >
          <GoogleIcon /> {google.pending ? t.googleRedirecting : t.google}
        </Btn>
      </div>

      <div style={{ marginTop: "auto", textAlign: "center", paddingTop: 24 }}>
        <span style={{ fontSize: 13, color: mute }}>
          {t.noAccount}{" "}
          <button
            type="button"
            onClick={() => onSwitch?.("signup")}
            style={{
              color: ink,
              fontWeight: 700,
              textDecoration: "none",
              cursor: "pointer",
              background: "none",
              border: "none",
              padding: "8px 0",
            }}
          >
            {t.signup} →
          </button>
        </span>
      </div>
    </div>
  );
};
