import Link from "next/link";
import type { ComponentPropsWithRef, ReactNode } from "react";
import { cx } from "./cx";
import styles from "./Button.module.css";

// docs/redesign-2026-12.md §4 — Button
// - variant: primary(--ink 바탕) · secondary(테두리, 기본값) · ghost(테두리 없음) · danger(--alert 글자)
// - size: lg 52px(모바일 시트 하단) · md 44px(기본) · sm 36px(PC 밀집 영역)
// - href 를 주면 next/link 의 <a>, 아니면 <button type="button">.

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "lg" | "md" | "sm";

interface ButtonOwnProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** 부모 폭을 꽉 채운다 (모바일 시트 하단 버튼 등). */
  block?: boolean;
  className?: string;
  children?: ReactNode;
}

export type ButtonAsButtonProps = ButtonOwnProps &
  Omit<ComponentPropsWithRef<"button">, keyof ButtonOwnProps> & {
    href?: undefined;
  };

export type ButtonAsLinkProps = ButtonOwnProps &
  Omit<ComponentPropsWithRef<"a">, keyof ButtonOwnProps | "href"> & {
    href: string;
  };

export type ButtonProps = ButtonAsButtonProps | ButtonAsLinkProps;

function buttonClassName({
  variant = "secondary",
  size = "md",
  block = false,
  className,
}: ButtonOwnProps): string {
  return cx(
    styles.button,
    styles[variant],
    styles[size],
    block && styles.block,
    className,
  );
}

function isLinkProps(props: ButtonProps): props is ButtonAsLinkProps {
  return typeof props.href === "string";
}

export function Button(props: ButtonProps) {
  if (isLinkProps(props)) {
    const { variant, size, block, className, children, href, ...rest } =
      props;
    return (
      <Link
        {...rest}
        href={href}
        className={buttonClassName({ variant, size, block, className })}
      >
        {children}
      </Link>
    );
  }

  const {
    variant,
    size,
    block,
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
      className={buttonClassName({ variant, size, block, className })}
    >
      {children}
    </button>
  );
}
