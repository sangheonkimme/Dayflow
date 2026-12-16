"use client";

import type { ComponentPropsWithRef, KeyboardEvent, ReactNode } from "react";
import { cx } from "./cx";
import styles from "./Segmented.module.css";

// docs/redesign-2026-12.md §4 — Segmented
// --sunken 트랙 위에 선택 항목만 --surface + --shadow-sm.
// 접근성: 컨테이너 role="group" + 각 버튼 aria-pressed. 그룹 이름(aria-label 또는
// aria-labelledby)은 타입으로 강제한다.

export type SegmentedValue = string | number;
export type SegmentedSize = "lg" | "md" | "sm";

export interface SegmentedOption<T extends SegmentedValue> {
  value: T;
  label: ReactNode;
  disabled?: boolean;
}

type SegmentedLabelling =
  | { "aria-label": string; "aria-labelledby"?: string }
  | { "aria-label"?: string; "aria-labelledby": string };

interface SegmentedOwnProps<T extends SegmentedValue> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  /** lg: 항목 44px(모바일) · md: 항목 38px, 트랙 44px(기본) · sm: 항목 30px, 트랙 36px */
  size?: SegmentedSize;
  /** 부모 폭을 꽉 채우고 항목을 같은 폭으로 나눈다. */
  block?: boolean;
  /** 전체 비활성 */
  disabled?: boolean;
  className?: string;
}

export type SegmentedProps<T extends SegmentedValue> = SegmentedOwnProps<T> &
  SegmentedLabelling &
  Omit<
    ComponentPropsWithRef<"div">,
    | keyof SegmentedOwnProps<T>
    | "children"
    | "role"
    | "aria-label"
    | "aria-labelledby"
  >;

export function Segmented<T extends SegmentedValue>({
  options,
  value,
  onChange,
  size = "md",
  block = false,
  disabled = false,
  className,
  ...rest
}: SegmentedProps<T>) {
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.defaultPrevented || event.nativeEvent.isComposing ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const { key, currentTarget } = event;
    if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "Home" && key !== "End") return;
    const group = currentTarget.parentElement;
    if (!group) return;
    const buttons = Array.from(group.querySelectorAll<HTMLButtonElement>(":scope > button:not(:disabled)"));
    const index = buttons.indexOf(currentTarget);
    if (index === -1) return;

    const direction = getComputedStyle(group).direction === "rtl" ? -1 : 1;
    const offset = key === "ArrowRight" ? direction : -direction;
    const next = key === "Home" ? 0 : key === "End" ? buttons.length - 1
      : (index + offset + buttons.length) % buttons.length;
    event.preventDefault();
    buttons[next].focus();
  };

  return (
    <div
      {...rest}
      role="group"
      className={cx(styles.track, styles[size], block && styles.block, className)}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={`${typeof option.value}:${option.value}`}
            type="button"
            aria-pressed={selected}
            disabled={disabled || option.disabled}
            className={cx(styles.item, selected && styles.selected)}
            onKeyDown={handleKeyDown}
            onClick={() => {
              if (!selected) onChange(option.value);
            }}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
