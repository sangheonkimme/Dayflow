import { SignupForm } from "./SignupForm";
import { AUTH_TEXT } from "@/screens/auth/authText";
import { BrandMark } from "@/screens/auth/BrandMark";
import type { AuthScreenProps } from "@/screens/auth/authRoute";

export const SignupScreen = ({
  lang = "ko",
  dark = false,
  onSwitch,
}: AuthScreenProps) => {
  const t = AUTH_TEXT[lang];
  const ink = "var(--ink)";
  const mute = "var(--ink-2)";

  return (
    <div
      style={{
        minHeight: "100dvh",
        background: "var(--paper)",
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

      <SignupForm lang={lang} dark={dark} onSwitch={onSwitch} />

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
