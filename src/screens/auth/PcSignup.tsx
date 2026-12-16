import { useState, type KeyboardEvent } from "react";
import { AUTH_TEXT } from "@/screens/auth/authText";
import { GoogleIcon } from "@/screens/auth/GoogleIcon";
import { EyeIcon } from "@/screens/auth/EyeIcon";
import { PCField } from "@/screens/auth/PcField";
import { Btn } from "@/screens/auth/Btn";
import { BrandPanel } from "@/screens/auth/PcBrandPanel";
import { PasswordStrength } from "@/screens/auth/PasswordStrength";
import { AgreeCheck } from "@/screens/auth/AgreeCheck";
import { SignupSent } from "@/screens/auth/SignupSent";
import type { AuthScreenProps } from "@/screens/auth/authRoute";
import { useGoogleSignIn, useSignupForm } from "@/screens/auth/useAuthForms";
import styles from "./PcAuth.module.css";

export const PCSignup = ({
  lang = "ko",
  dark = false,
  onSwitch,
}: AuthScreenProps) => {
  const t = AUTH_TEXT[lang];
  const form = useSignupForm();
  const google = useGoogleSignIn();
  const [showPwd, setShowPwd] = useState(false);
  const ink = "var(--ink)";
  const mute = "var(--ink-2)";
  const subtle = "var(--ink-3)";
  const errorMsg = form.error ?? google.error;
  const busy = form.submitting || google.pending;
  const preventCompositionSubmit = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" && event.nativeEvent.isComposing) event.preventDefault();
  };

  return (
    <div className={styles.screen}>
      <BrandPanel dark={dark} lang={lang} />
      <div className={styles.formPanel}>
        <div
          style={{
            width: "100%",
            maxWidth: 380,
            display: "flex",
            flexDirection: "column",
            gap: 22,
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
              {t.signupEyebrow}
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
              {t.signupTitle}
            </h1>
            <p
              style={{ fontSize: 14, color: mute, margin: 0, lineHeight: 1.5 }}
            >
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
              <Btn
                kind="google"
                dark={dark}
                size="large"
                disabled={busy}
                onClick={google.start}
              >
                <GoogleIcon />{" "}
                {google.pending ? t.googleRedirecting : t.google}
              </Btn>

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

              <form
                className={styles.credentials}
                noValidate
                aria-busy={busy}
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!busy) void form.submit();
                }}
              >
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <PCField
                    label={t.name}
                    name="name"
                    autoComplete="name"
                    value={form.name}
                    onChange={(e) => form.setName(e.target.value)}
                    onKeyDown={preventCompositionSubmit}
                    placeholder={t.namePlaceholder}
                    error={form.fieldErrors.name ? t.nameRequired : null}
                    disabled={busy}
                  />
                  <PCField
                    label={t.email}
                    type="email"
                    name="email"
                    autoComplete="email"
                    inputMode="email"
                    value={form.email}
                    onChange={(e) => form.setEmail(e.target.value)}
                    onKeyDown={preventCompositionSubmit}
                    placeholder="you@example.com"
                    error={form.fieldErrors.email ? t.emailInvalid : null}
                    disabled={busy}
                  />
                  <div>
                    <PCField
                      label={t.password}
                      type={showPwd ? "text" : "password"}
                      name="new-password"
                      autoComplete="new-password"
                      value={form.pwd}
                      onChange={(e) => form.setPwd(e.target.value)}
                      onKeyDown={preventCompositionSubmit}
                      placeholder={t.pwdPlaceholder}
                      error={form.fieldErrors.pwd ? t.pwdTooShort : null}
                      disabled={busy}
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
                    padding: "14px 16px",
                    background: dark
                      ? "rgba(255,255,255,0.04)"
                      : "rgba(0,0,0,0.025)",
                    borderRadius: 10,
                  }}
                >
                  <AgreeCheck
                    checked={form.agree}
                    onChange={form.setAgree}
                    disabled={busy}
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
                    className={styles.error}
                    style={{
                      fontSize: 12,
                      textAlign: "center",
                      lineHeight: 1.5,
                    }}
                  >
                    {errorMsg}
                  </div>
                )}
                <Btn
                  kind="primary"
                  dark={dark}
                  size="large"
                  type="submit"
                  disabled={busy}
                >
                  {form.submitting ? t.creating : `${t.create} →`}
                </Btn>
              </form>
            </>
          )}

          <div style={{ textAlign: "center" }}>
            <span style={{ fontSize: 14, color: mute }}>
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
                  borderBottom: `1.5px solid ${ink}`,
                  padding: 0,
                }}
              >
                {t.login}
              </button>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
