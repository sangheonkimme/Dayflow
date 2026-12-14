import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";
import styles from "./PageHeader.module.css";

// docs/redesign-2026-12.md §4 — PageHeader
// [sub: 제목 위 작은 줄(날짜 등)]
// [h1 제목 --text-xl] [children: 제목 바로 옆(월 이동 등)]      [actions: 오른쪽 버튼들]
// 손글씨 부제 슬롯은 없다.

interface PageHeaderOwnProps {
  /** 화면 제목. h1 로 렌더된다. */
  title: ReactNode;
  /** 제목 위 보조줄 (예: "12월 14일 월요일"). --text-sm, --ink-3 */
  sub?: ReactNode;
  /** 오른쪽 액션 슬롯 (Button 등). 좁으면 아래로 줄바꿈된다. */
  actions?: ReactNode;
  /** 제목과 같은 줄, 제목 바로 오른쪽에 놓인다 (예: ‹ 2026년 12월 › 월 이동). */
  children?: ReactNode;
  className?: string;
}

export type PageHeaderProps = PageHeaderOwnProps &
  Omit<HTMLAttributes<HTMLElement>, keyof PageHeaderOwnProps>;

export function PageHeader({
  title,
  sub,
  actions,
  children,
  className,
  ...rest
}: PageHeaderProps) {
  return (
    <header {...rest} className={cx(styles.header, className)}>
      <div className={styles.lead}>
        {sub != null && <p className={styles.sub}>{sub}</p>}
        <div className={styles.titleRow}>
          <h1 className={styles.title}>{title}</h1>
          {children}
        </div>
      </div>
      {actions != null && <div className={styles.actions}>{actions}</div>}
    </header>
  );
}
