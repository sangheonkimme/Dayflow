import Link from "next/link";
import type { ComponentPropsWithRef } from "react";
import { cx } from "./cx";
import styles from "./ActionControl.module.css";

export type ActionButtonProps = ComponentPropsWithRef<"button"> & { href?: undefined };
export type ActionLinkProps = Omit<ComponentPropsWithRef<"a">, "href"> & { href: string };

export function ActionControl(props: ActionButtonProps | ActionLinkProps) {
  if (typeof props.href === "string") {
    return <Link {...props} className={cx(styles.control, props.className)} />;
  }
  const { href: _href, type = "button", className, ...rest } = props;
  return <button {...rest} type={type} className={cx(styles.control, className)} />;
}
