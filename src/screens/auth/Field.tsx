import { useId, type ChangeEvent, type HTMLAttributes, type KeyboardEvent, type ReactNode } from "react";

// 인증 화면 입력칸 (모바일·PC 공용). PC 는 PcField 가 크기만 바꿔 감싼다.
export interface AuthFieldProps {
  label?: string;
  type?: string;
  value: string;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
  dark?: boolean;
  rightSlot?: ReactNode;
  autoFocus?: boolean;
  placeholder?: string;
  /** 입력칸 아래 빨간 안내. 있으면 aria-invalid 도 켠다. */
  error?: string | null;
  /** 입력칸 아래 회색 안내 (error 가 있으면 가려진다). */
  hint?: string | null;
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
  name?: string;
  /** 비밀번호 관리자·자동완성용 (email, current-password, new-password, name …) */
  autoComplete?: string;
  inputMode?: HTMLAttributes<HTMLInputElement>["inputMode"];
  required?: boolean;
  /** PC 변형용 크기 */
  size?: "md" | "lg";
}

export const Field = ({
  label,
  type = "text",
  value,
  onChange,
  dark,
  rightSlot,
  autoFocus,
  placeholder,
  error,
  hint,
  onKeyDown,
  name,
  autoComplete,
  inputMode,
  required,
  size = "lg",
}: AuthFieldProps) => {
  const id = useId();
  const noteId = `${id}-note`;
  const pc = size === "md";
  const ink = dark ? "#fff" : "#1a1814";
  const mute = dark ? "rgba(255,255,255,0.55)" : "rgba(26,24,20,0.55)";
  const bg = dark ? (pc ? "rgba(255,255,255,0.04)" : "rgba(255,255,255,0.06)") : "#fff";
  const line = error
    ? "#dc4c3e"
    : dark
      ? pc
        ? "rgba(255,255,255,0.12)"
        : "rgba(255,255,255,0.14)"
      : "rgba(0,0,0,0.1)";
  const note = error || hint;
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: pc ? 7 : 6,
        width: "100%",
      }}
    >
      {label && (
        <label
          htmlFor={id}
          style={{
            fontSize: pc ? 13 : 12,
            fontWeight: 600,
            color: mute,
            letterSpacing: "0.01em",
          }}
        >
          {label}
        </label>
      )}
      <div
        style={{
          position: "relative",
          background: bg,
          border: `1px solid ${line}`,
          borderRadius: pc ? 10 : 12,
          transition: "border-color 0.15s",
        }}
      >
        <input
          id={id}
          type={type}
          name={name}
          value={value}
          onChange={onChange}
          onKeyDown={onKeyDown}
          autoFocus={autoFocus}
          autoComplete={autoComplete}
          inputMode={inputMode}
          required={required}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? noteId : undefined}
          style={{
            width: "100%",
            padding: pc ? "12px 14px" : "13px 14px",
            paddingRight: rightSlot ? 44 : 14,
            border: "none",
            background: "transparent",
            fontSize: pc ? 14 : 15,
            fontFamily: "inherit",
            color: ink,
            outline: "none",
            boxSizing: "border-box",
          }}
        />
        {rightSlot && (
          <div
            style={{
              position: "absolute",
              right: 10,
              top: "50%",
              transform: "translateY(-50%)",
            }}
          >
            {rightSlot}
          </div>
        )}
      </div>
      {note && (
        <span
          id={noteId}
          style={{
            fontSize: pc ? 12 : 11,
            color: error ? "#dc4c3e" : mute,
            fontWeight: 500,
          }}
        >
          {note}
        </span>
      )}
    </div>
  );
};
