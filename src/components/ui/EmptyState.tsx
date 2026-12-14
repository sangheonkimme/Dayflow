import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";
import styles from "./EmptyState.module.css";

// docs/redesign-2026-12.md §4 — EmptyState
// 제목 + 한 줄 설명 + 선택적 액션(Button 등). 가운데 정렬.
// 제목은 문단(<p>)이라 화면 제목 위계를 건드리지 않는다.

interface EmptyStateOwnProps {
  /** 예: "아직 기록이 없어요" */
  title: ReactNode;
  /** 한 줄 설명. 예: "＋ 기록으로 첫 거래를 남겨 보세요" */
  description?: ReactNode;
  /** 예: <Button variant="primary">기록하기</Button> */
  action?: ReactNode;
  /** 작은 카드 안에서 쓸 때 여백을 줄인다. */
  compact?: boolean;
  className?: string;
}

export type EmptyStateProps = EmptyStateOwnProps &
  Omit<HTMLAttributes<HTMLDivElement>, keyof EmptyStateOwnProps | "children">;

export function EmptyState({
  title,
  description,
  action,
  compact = false,
  className,
  ...rest
}: EmptyStateProps) {
  return (
    <div
      {...rest}
      className={cx(styles.empty, compact && styles.compact, className)}
    >
      <p className={styles.title}>{title}</p>
      {description != null && (
        <p className={styles.description}>{description}</p>
      )}
      {action != null && <div className={styles.action}>{action}</div>}
    </div>
  );
}
