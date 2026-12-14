import Link from "next/link";
import type { ComponentPropsWithRef, ReactNode } from "react";
import { cx } from "./cx";
import styles from "./IconButton.module.css";

// docs/redesign-2026-12.md §4 — IconButton
// 정사각 44px(md, 기본) / 36px(sm). 글자 없는 버튼이라 aria-label 을 타입으로 강제한다.
// 아이콘은 children 으로 (<Icon name="..." />). aria-pressed="true" 면 눌린 모양.

export type IconButtonSize = "md" | "sm";
export type IconButtonVariant = "secondary" | "ghost";

interface IconButtonOwnProps {
  /** 필수 — 화면에 글자가 없으므로 이 문구가 버튼 이름이 된다. */
  "aria-label": string;
  /** 아이콘 (예: <Icon name="search" />) */
  children: ReactNode;
  size?: IconButtonSize;
  /** secondary: 테두리 있음(기본) · ghost: 테두리 없음 */
  variant?: IconButtonVariant;
  className?: string;
}

export type IconButtonAsButtonProps = IconButtonOwnProps &
  Omit<ComponentPropsWithRef<"button">, keyof IconButtonOwnProps> & {
    href?: undefined;
  };

export type IconButtonAsLinkProps = IconButtonOwnProps &
  Omit<ComponentPropsWithRef<"a">, keyof IconButtonOwnProps | "href"> & {
    href: string;
  };

export type IconButtonProps = IconButtonAsButtonProps | IconButtonAsLinkProps;

function iconButtonClassName(
  size: IconButtonSize = "md",
  variant: IconButtonVariant = "secondary",
  className?: string,
): string {
  return cx(styles.iconButton, styles[size], styles[variant], className);
}

function isLinkProps(props: IconButtonProps): props is IconButtonAsLinkProps {
  return typeof props.href === "string";
}

export function IconButton(props: IconButtonProps) {
  if (isLinkProps(props)) {
    const { size, variant, className, children, href, ...rest } = props;
    return (
      <Link
        {...rest}
        href={href}
        className={iconButtonClassName(size, variant, className)}
      >
        {children}
      </Link>
    );
  }

  const {
    size,
    variant,
    className,
    children,
    href: _href,
    type = "button",
    ...rest
  } = props;
  return (
    <button
      {...rest}
      type={type}
      className={iconButtonClassName(size, variant, className)}
    >
      {children}
    </button>
  );
}
