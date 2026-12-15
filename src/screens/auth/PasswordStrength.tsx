import { pwdScore } from "@/screens/auth/pwdScore";
import type { AuthText } from "@/screens/auth/authText";

const COLORS = ["#dc4c3e", "#dc4c3e", "#e8a93a", "#4a8d5a"];

// 비밀번호 입력칸 아래 강도 막대 (가입·재설정 공용). 비어 있으면 그리지 않는다.
export const PasswordStrength = ({
  pwd,
  dark,
  t,
}: {
  pwd: string;
  dark?: boolean;
  t: AuthText;
}) => {
  if (!pwd) return null;
  const score = pwdScore(pwd);
  const labels = [t.pwdWeak, t.pwdWeak, t.pwdMid, t.pwdStrong];
  return (
    <div
      style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6 }}
    >
      <div style={{ display: "flex", gap: 4, flex: 1 }} aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            style={{
              flex: 1,
              height: 4,
              borderRadius: 2,
              background:
                i < score
                  ? COLORS[score]
                  : dark
                    ? "rgba(255,255,255,0.1)"
                    : "rgba(0,0,0,0.08)",
            }}
          />
        ))}
      </div>
      <span style={{ fontSize: 11, fontWeight: 700, color: COLORS[score] }}>
        {labels[score]}
      </span>
    </div>
  );
};
