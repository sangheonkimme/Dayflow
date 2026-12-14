import type { ReactNode } from "react";
import styles from "@/screens/mobile/mobile.module.css";

export const SectionHeader = ({
  title,
  action,
  onAction,
}: {
  title: ReactNode;
  action?: ReactNode;
  onAction?: () => void;
}) => (
  <div className={styles.dfmSectionH}>
    <h2>{title}</h2>
    {action &&
      (onAction ? (
        <button type="button" className={styles.more} onClick={onAction}>
          {action} →
        </button>
      ) : (
        <span className={styles.more}>{action}</span>
      ))}
  </div>
);
