import accessibility from "@/components/ui/visuallyHidden.module.css";
import type { ReactNode } from "react";

// 가입 동의 체크박스 — 실제 <input type="checkbox"> (키보드·스크린리더 그대로 동작).
export const AgreeCheck = ({
  checked,
  onChange,
  children,
  invalid,
  disabled,
  requiredLabel,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  children: ReactNode;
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
      color: invalid ? "var(--alert)" : "var(--ink-2)",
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
        accentColor: "var(--ink)",
      }}
    />
    <span>
      {children}{" "}
      {requiredLabel && (
        <span style={{ color: "var(--alert)" }}>
          <span aria-hidden="true">*</span>
          <span className={accessibility.visuallyHidden}>
            ({requiredLabel})
          </span>
        </span>
      )}
    </span>
  </label>
);
