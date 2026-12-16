import type { ReactNode } from "react";

// 가입 동의 체크박스 — 실제 <input type="checkbox"> (키보드·스크린리더 그대로 동작).
export const AgreeCheck = ({
  checked,
  onChange,
  children,
  dark,
  invalid,
  disabled,
  requiredLabel,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  children: ReactNode;
  dark?: boolean;
  disabled?: boolean;
  /** 필수인데 체크하지 않고 제출한 경우 */
  invalid?: boolean;
  /** 있으면 필수 표시(*)와 함께 스크린리더용 문구로 쓴다 */
  requiredLabel?: string;
}) => (
  <label
    style={{
      display: "flex",
      alignItems: "flex-start",
      gap: 10,
      cursor: "pointer",
      fontSize: 13,
      color: invalid
        ? "#dc4c3e"
        : dark
          ? "rgba(255,255,255,0.6)"
          : "rgba(26,24,20,0.6)",
      lineHeight: 1.5,
    }}
  >
    <input
      type="checkbox"
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
      required={!!requiredLabel}
      aria-invalid={invalid ? true : undefined}
      style={{
        width: 18,
        height: 18,
        margin: "1px 0 0",
        flexShrink: 0,
        accentColor: dark ? "#ffd84d" : "#1a1814",
      }}
    />
    <span>
      {children}{" "}
      {requiredLabel && (
        <span style={{ color: "#dc4c3e" }}>
          <span aria-hidden="true">*</span>
          <span
            style={{
              position: "absolute",
              width: 1,
              height: 1,
              overflow: "hidden",
              clip: "rect(0 0 0 0)",
            }}
          >
            ({requiredLabel})
          </span>
        </span>
      )}
    </span>
  </label>
);
