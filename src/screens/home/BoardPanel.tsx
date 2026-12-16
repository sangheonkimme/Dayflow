import { useId, type ReactNode } from "react";
import { Button, Card } from "@/components/ui";
import { cx } from "@/components/ui/cx";
import { SAVE_FAILED } from "@/hooks/useFormAction";
import styles from "./StickyNotes.module.css";

export interface PaperProps {
  className?: string;
  /** 보드 위에 붙는 종이로 그린다(홈 보드). 없으면 혼자 서는 카드(모바일). */
  onBoard?: boolean;
}

export function SaveError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className={styles.saveError}>
      <span role="alert">{SAVE_FAILED}</span>
      <Button size="sm" onClick={onRetry}>다시 저장</Button>
    </div>
  );
}

/** 카드 또는 보드 위 종이 — 머리줄(제목 + 오른쪽 동작)과 본문. */
export function Panel({
  onBoard,
  heading,
  actions,
  className,
  children,
}: PaperProps & { heading: string; actions?: ReactNode; children: ReactNode }) {
  const headingId = useId();
  if (!onBoard) {
    return (
      <Card
        as="section"
        padding="sm"
        className={cx(styles.deskCard, className)}
        heading={heading}
        actions={actions}
      >
        {children}
      </Card>
    );
  }
  return (
    <section className={cx(styles.paper, className)} aria-labelledby={headingId}>
      <div className={styles.paperHead}>
        <h3 id={headingId} className={styles.paperTitle}>
          {heading}
        </h3>
        {actions}
      </div>
      {children}
    </section>
  );
}
