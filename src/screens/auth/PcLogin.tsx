import { useState, type KeyboardEvent } from "react";
import { AUTH_TEXT } from "@/screens/auth/authText";
import { GoogleIcon } from "@/screens/auth/GoogleIcon";
import { EyeIcon } from "@/screens/auth/EyeIcon";
import { PCField } from "@/screens/auth/PcField";
import { PCBtn } from "@/screens/auth/PcBtn";
import { BrandPanel } from "@/screens/auth/PcBrandPanel";
import type { AuthScreenProps } from "@/screens/auth/authRoute";
import {
  useCallbackError,
  useGoogleSignIn,
  useLoginForm,
} from "@/screens/auth/useAuthForms";

export const PCLogin = ({
  lang = "ko",
  dark = false,
  onSwitch,
  next,
}: AuthScreenProps & { next?: string }) => {
  const t = AUTH_TEXT[lang];
  const form = useLoginForm({ remember: true });
  const google = useGoogleSignIn(next);
  const callbackError = useCallbackError();
  const [showPwd, setShowPwd] = useState(false);
  const busy = form.submitting || google.pending;

  const onEnter = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void form.submit();
    }
  };
  const ink = dark ? "#fff" : "#1a1814";
  const mute = dark ? "rgba(255,255,255,0.6)" : "rgba(26,24,20,0.6)";
  const subtle = dark ? "rgba(255,255,255,0.4)" : "rgba(26,24,20,0.42)";
  const errorMsg =
    form.error ??
    google.error ??
    (callbackError ? t.loginCallbackErrors[callbackError] : null);

  return (
    <div
      style={{
        display: "flex",
        minHeight: "100vh",
        background: dark ? "#0e0d0a" : "#faf7f0",
      }}
    >
      <BrandPanel dark={dark} lang={lang} />
      <div
        style={{
          flex: 1,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 48,
          color: ink,
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: 380,
            display: "flex",
            flexDirection: "column",
            gap: 24,
          }}
        >
          <div>
            <div
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: mute,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
              }}
            >
              {t.loginEyebrow}
            </div>
            <h1
              style={{
                fontSize: 30,
                fontWeight: 800,
                letterSpacing: "-0.025em",
                margin: "10px 0 8px",
                lineHeight: 1.15,
              }}
            >
              {t.loginTitle}
            </h1>
            <p
              style={{ fontSize: 14, color: mute, margin: 0, lineHeight: 1.5 }}
            >
              {t.loginSub}
            </p>
          </div>

          <PCBtn
            kind="google"
            dark={dark}
            size="lg"
            disabled={busy}
            onClick={google.start}
          >
            <GoogleIcon /> {google.pending ? t.googleRedirecting : t.google}
          </PCBtn>

          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                flex: 1,
                height: 1,
                background: dark
                  ? "rgba(255,255,255,0.08)"
                  : "rgba(0,0,0,0.08)",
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
                background: dark
                  ? "rgba(255,255,255,0.08)"
                  : "rgba(0,0,0,0.08)",
              }}
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <PCField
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
            <PCField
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
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                cursor: "pointer",
                fontSize: 13,
                color: mute,
              }}
            >
              <input
                type="checkbox"
                checked={form.remember}
                onChange={(e) => form.setRemember(e.target.checked)}
                style={{
                  width: 16,
                  height: 16,
                  accentColor: dark ? "#ffd84d" : "#1a1814",
                }}
              />
              {t.rememberEmail}
            </label>
            <button
              type="button"
              onClick={() => onSwitch?.("forgot")}
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: ink,
                textDecoration: "none",
                cursor: "pointer",
                background: "none",
                border: "none",
                padding: 0,
              }}
            >
              {t.forgot}
            </button>
          </div>

          {errorMsg && (
            <div
              role="alert"
              style={{
                fontSize: 12,
                color: "#dc4c3e",
                textAlign: "center",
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
                      padding: 0,
                      textDecoration: "underline",
                      cursor: form.resendRemaining > 0 ? "default" : "pointer",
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
                lineHeight: 1.5,
              }}
            >
              {form.notice}
            </div>
          )}
          <PCBtn
            kind="primary"
            dark={dark}
            size="lg"
            onClick={form.submit}
            disabled={!form.canSubmit || google.pending}
          >
            {form.submitting ? t.signingIn : `${t.signin} →`}
          </PCBtn>

          <div style={{ textAlign: "center", paddingTop: 8 }}>
            <span style={{ fontSize: 14, color: mute }}>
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
                  borderBottom: `1.5px solid ${ink}`,
                  padding: 0,
                }}
              >
                {t.signup}
              </button>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
