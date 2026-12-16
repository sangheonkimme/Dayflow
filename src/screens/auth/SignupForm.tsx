import { useState, type KeyboardEvent } from "react";
import { AUTH_TEXT } from "@/screens/auth/authText";
import { GoogleIcon } from "@/screens/auth/GoogleIcon";
import { EyeIcon } from "@/screens/auth/EyeIcon";
import { AuthField } from "@/screens/auth/AuthField";
import { Button } from "@/components/ui";
import { PasswordStrength } from "@/screens/auth/PasswordStrength";
import { AgreeCheck } from "@/screens/auth/AgreeCheck";
import { SignupSent } from "@/screens/auth/SignupSent";
import type { AuthScreenProps } from "@/screens/auth/authRoute";
import { useGoogleSignIn, useSignupForm } from "@/screens/auth/useAuthForms";
import styles from "./SignupForm.module.css";

export function SignupForm({ lang = "ko", dark = false, onSwitch }: AuthScreenProps) {
  const t = AUTH_TEXT[lang];
  const form = useSignupForm();
  const google = useGoogleSignIn();
  const [showPwd, setShowPwd] = useState(false);
  const errorMsg = form.error ?? google.error;
  const busy = form.submitting || google.pending;
  const preventCompositionSubmit = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" && event.nativeEvent.isComposing) event.preventDefault();
  };

  if (form.sentTo) {
    return (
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
    );
  }

  return (
    <>
      <Button block size="lg" disabled={busy} onClick={google.start}>
        <GoogleIcon /> {google.pending ? t.googleRedirecting : t.google}
      </Button>
      <div className={styles.separator}>{t.or}</div>
      <form
        className={styles.credentials}
        noValidate
        aria-busy={busy}
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) void form.submit();
        }}
      >
        <div className={styles.fields}>
          <AuthField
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
          <AuthField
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
            <AuthField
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

        <div className={styles.agreement}>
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
          <div role="alert" className={styles.error}>{errorMsg}</div>
        )}
        <Button block variant="primary" size="lg" type="submit" disabled={busy}>
          {form.submitting ? t.creating : `${t.create} →`}
        </Button>
      </form>
    </>
  );
}
