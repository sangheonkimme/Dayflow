import { useId, type HTMLAttributes, type ReactNode } from "react";
import { cx } from "./cx";
import styles from "./Card.module.css";

// docs/redesign-2026-12.md §4 — Card
// --surface + 1px --line + --radius-lg, 그림자 없음.
// heading/actions 를 주면 카드 머리줄(제목 --text-md/600 + 오른쪽 링크·버튼)을 그린다.

export type CardElement = "div" | "section" | "article" | "aside" | "li";
/** none 0 · sm 16 · md 24(기본, 카드 안쪽) · lg 32 */
export type CardPadding = "none" | "sm" | "md" | "lg";

interface CardOwnProps {
  /** 렌더할 요소. 기본 div. 제목이 있는 독립 영역이면 "section". */
  as?: CardElement;
  padding?: CardPadding;
  /** 카드 제목 (h2 기본) */
  heading?: ReactNode;
  headingLevel?: 2 | 3;
  /** 머리줄 오른쪽 슬롯 (예: "전체 거래" 링크) */
  actions?: ReactNode;
  className?: string;
  children?: ReactNode;
}

export type CardProps = CardOwnProps &
  Omit<HTMLAttributes<HTMLElement>, keyof CardOwnProps>;

const PADDING_CLASS: Record<CardPadding, string> = {
  none: styles.padNone,
  sm: styles.padSm,
  md: styles.padMd,
  lg: styles.padLg,
};

export function Card({
  as: Tag = "div",
  padding = "md",
  heading,
  headingLevel = 2,
  actions,
  className,
  children,
  ...rest
}: CardProps) {
  const id = useId();
  const Heading = headingLevel === 3 ? "h3" : "h2";
  const hasHeading = heading != null && typeof heading !== "boolean" && heading !== "";
  const hasHead = hasHeading || actions != null;
  const headingId = Tag === "section" && hasHeading &&
    rest["aria-label"] === undefined && rest["aria-labelledby"] === undefined
    ? `${id}-heading` : undefined;
  return (
    <Tag
      {...rest}
      aria-labelledby={rest["aria-labelledby"] ?? headingId}
      className={cx(styles.card, PADDING_CLASS[padding], className)}
    >
      {hasHead && (
        <div className={styles.head}>
          {hasHeading && (
            <Heading id={headingId} className={styles.heading}>{heading}</Heading>
          )}
          {actions != null && <div className={styles.actions}>{actions}</div>}
        </div>
      )}
      {children}
    </Tag>
  );
}
