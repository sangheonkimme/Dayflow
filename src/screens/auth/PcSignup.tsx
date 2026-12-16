import { SignupForm } from "./SignupForm";
import { AUTH_TEXT } from "@/screens/auth/authText";
import { BrandPanel } from "@/screens/auth/PcBrandPanel";
import type { AuthScreenProps } from "@/screens/auth/authRoute";
import styles from "./PcAuth.module.css";

export const PCSignup = ({
  lang = "ko",
  dark = false,
  onSwitch,
}: AuthScreenProps) => {
  const t = AUTH_TEXT[lang];
  const ink = "var(--ink)";
  const mute = "var(--ink-2)";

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

          <SignupForm lang={lang} dark={dark} onSwitch={onSwitch} />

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
