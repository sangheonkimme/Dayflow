import { Btn } from "@/screens/auth/Btn";
import type { AuthText } from "@/screens/auth/authText";

// 가입 후 '인증 메일 확인' 상태 (PC·모바일 공용).
export const SignupSent = ({
  t,
  dark,
  email,
  onResend,
  resending,
  resendRemaining,
  notice,
  error,
  onLogin,
}: {
  t: AuthText;
  dark?: boolean;
  email: string;
  onResend: () => void;
  resending: boolean;
  resendRemaining: number;
  notice: string | null;
  error: string | null;
  onLogin?: () => void;
}) => {
  const ink = dark ? "#fff" : "#1a1814";
  const mute = dark ? "rgba(255,255,255,0.6)" : "rgba(26,24,20,0.6)";
  return (
    <div
      role="status"
      style={{ display: "flex", flexDirection: "column", gap: 16, color: ink }}
    >
      <h2
        style={{
          fontSize: 22,
          fontWeight: 800,
          letterSpacing: "-0.02em",
          margin: 0,
        }}
      >
        {t.signupSentTitle}
      </h2>
      <div
        style={{
          alignSelf: "flex-start",
          maxWidth: "100%",
          padding: "8px 14px",
          background: dark ? "rgba(255,255,255,0.04)" : "#fff",
          border: dark
            ? "1px solid rgba(255,255,255,0.08)"
            : "1px solid rgba(0,0,0,0.06)",
          borderRadius: 99,
          fontSize: 13,
          fontWeight: 600,
          overflowWrap: "anywhere",
        }}
      >
        {email}
      </div>
      <p style={{ fontSize: 13, color: mute, margin: 0, lineHeight: 1.6 }}>
        {t.signupSentSub}
      </p>
      {error && (
        <div role="alert" style={{ fontSize: 12, color: "#dc4c3e", lineHeight: 1.5 }}>
          {error}
        </div>
      )}
      {notice && (
        <div style={{ fontSize: 12, color: "#4a8d5a", lineHeight: 1.5 }}>
          {notice}
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <Btn kind="primary" dark={dark} onClick={onLogin}>
          {t.goLogin} →
        </Btn>
        <Btn
          kind="ghost"
          dark={dark}
          onClick={onResend}
          disabled={resending || resendRemaining > 0}
        >
          {resending ? t.resending : resendRemaining > 0 ? t.resendIn(resendRemaining) : t.resendConfirm}
        </Btn>
      </div>
      <p style={{ fontSize: 12, color: mute, margin: 0, lineHeight: 1.5 }}>
        {t.checkSpam}
      </p>
    </div>
  );
};
