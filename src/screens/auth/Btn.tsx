import type { ReactNode } from "react";
import styles from "./Btn.module.css";

type AuthBtnKind = "primary" | "google" | "ghost" | "yellow";

interface BtnProps {
  children: ReactNode;
  kind?: AuthBtnKind;
  onClick?: () => void;
  dark?: boolean;
  disabled?: boolean;
  full?: boolean;
  type?: "button" | "submit";
  size?: "regular" | "large";
}

export const Btn = ({
  children,
  kind = "primary",
  onClick,
  dark,
  disabled,
  full = true,
  type = "button",
  size = "regular",
}: BtnProps) => {
  const className = [
    styles.button,
    styles[kind],
    styles[size],
    dark ? styles.dark : "",
    full ? styles.full : "",
  ].filter(Boolean).join(" ");

  return (
    <button type={type} onClick={onClick} disabled={disabled} className={className}>
      {children}
    </button>
  );
};
