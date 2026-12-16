import { useState } from "react";
import { AUTH_TEXT } from "@/screens/auth/authText";
import { EyeIcon } from "@/screens/auth/EyeIcon";
import { BrandMark } from "@/screens/auth/BrandMark";
import { Field } from "@/screens/auth/Field";
import { Btn } from "@/screens/auth/Btn";
import { GoogleIcon } from "@/screens/auth/GoogleIcon";
import { PasswordStrength } from "@/screens/auth/PasswordStrength";
import { AgreeCheck } from "@/screens/auth/AgreeCheck";
import { SignupSent } from "@/screens/auth/SignupSent";
import type { AuthScreenProps } from "@/screens/auth/authRoute";
import { useGoogleSignIn, useSignupForm } from "@/screens/auth/useAuthForms";

export const SignupScreen = ({
  lang = "ko",
  dark = false,
  onSwitch,
}: AuthScreenProps) => {
  const t = AUTH_TEXT[lang];
  const form = useSignupForm();
  const google = useGoogleSignIn();
  const [showPwd, setShowPwd] = useState(false);
  const ink = dark ? "#fff" : "#1a1814";
  const mute = dark ? "rgba(255,255,255,0.6)" : "rgba(26,24,20,0.6)";
  const errorMsg = form.error ?? google.error;
  const busy = form.submitting || google.pending;

  return (
    <div
      style={{
        minHeight: "100dvh",
        background: dark ? "#0e0d0a" : "#faf7f0",
        padding: "44px 24px 28px",
        display: "flex",
        flexDirection: "column",
        gap: 22,
        color: ink,
      }}
    >
      <div>
        <BrandMark dark={dark} size={28} />
        <h1
          style={{
            fontSize: 26,
            fontWeight: 800,
            letterSpacing: "-0.025em",
            margin: "24px 0 8px",
            lineHeight: 1.15,
          }}
        >
          {t.signupTitle}
        </h1>
        <p style={{ fontSize: 13, color: mute, margin: 0, lineHeight: 1.5 }}>
          {t.signupSub}
        </p>
      </div>

      {form.sentTo ? (
        <SignupSent
          t={t}
          dark={dark}
          email={form.sentTo}
          onResend={form.resend}
          resending={form.resending}
          resendRemaining={form.resendRemaining}
          notice={form.notice}
          error={form.error}
          onLogin={() => onSwitch?.("login")}
        />
      ) : (
        <>
          <Btn kind="google" dark={dark} disabled={busy} onClick={google.start}>
            <GoogleIcon /> {google.pending ? t.googleRedirecting : t.google}
          </Btn>

          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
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
                color: mute,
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

          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <Field
              label={t.name}
              name="name"
              autoComplete="name"
              value={form.name}
              onChange={(e) => form.setName(e.target.value)}
              placeholder={t.namePlaceholder}
              error={form.fieldErrors.name ? t.nameRequired : null}
              dark={dark}
            />
            <Field
              label={t.email}
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              value={form.email}
              onChange={(e) => form.setEmail(e.target.value)}
              placeholder="you@example.com"
              error={form.fieldErrors.email ? t.emailInvalid : null}
              dark={dark}
            />
            <div>
              <Field
                label={t.password}
                type={showPwd ? "text" : "password"}
                name="new-password"
                autoComplete="new-password"
                value={form.pwd}
                onChange={(e) => form.setPwd(e.target.value)}
                placeholder={t.pwdPlaceholder}
                error={form.fieldErrors.pwd ? t.pwdTooShort : null}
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
              <PasswordStrength pwd={form.pwd} dark={dark} t={t} />
            </div>
          </div>

          <div
            style={{
              padding: "12px 14px",
              background: dark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.02)",
              borderRadius: 12,
            }}
          >
            <AgreeCheck
              checked={form.agree}
              onChange={form.setAgree}
              dark={dark}
              invalid={form.fieldErrors.agree}
              requiredLabel={t.required}
            >
              {t.agree1}
            </AgreeCheck>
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
            </div>
          )}
          <Btn kind="primary" dark={dark} onClick={form.submit} disabled={busy}>
            {form.submitting ? t.creating : `${t.create} →`}
          </Btn>
        </>
      )}

      <div style={{ textAlign: "center", marginTop: "auto", paddingTop: 8 }}>
        <span style={{ fontSize: 13, color: mute }}>
          {t.haveAccount}{" "}
          <button
            type="button"
            onClick={() => onSwitch?.("login")}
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
            {t.login}
          </button>
        </span>
      </div>
    </div>
  );
};
