import { pwdScore } from "@/screens/auth/pwdScore";
import type { AuthText } from "@/screens/auth/authText";

const COLORS = ["var(--alert)", "var(--alert)", "var(--warning)", "var(--success)"];

// 비밀번호 입력칸 아래 강도 막대 (가입·재설정 공용). 비어 있으면 그리지 않는다.
export const PasswordStrength = ({
  pwd,
  t,
}: {
  pwd: string;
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
              background: i < score ? COLORS[score] : "var(--line)",
            }}
          />
        ))}
      </div>
      <span style={{ fontSize: "var(--text-xs)", fontWeight: "var(--weight-semibold)", color: COLORS[score] }}>
        {labels[score]}
      </span>
    </div>
  );
};
