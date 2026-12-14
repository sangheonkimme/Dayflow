import type { ReactNode } from "react";
import styles from "./timers.module.css";

const R = 70;
const C = 2 * Math.PI * R;

interface TimerDialProps {
  /** 0~1 남은 비율. 생략하면 진행 링 없이 트랙만 그린다. */
  progress?: number;
  /** 큰 숫자 */
  time: ReactNode;
  /** 숫자 아래 작은 설명 */
  caption?: ReactNode;
  /** 긴 숫자(스톱워치)용 작은 글자 */
  compact?: boolean;
}

/** 타이머 3종이 함께 쓰는 원형 표시부. */
export function TimerDial({ progress, time, caption, compact }: TimerDialProps) {
  return (
    <div className={styles.dial}>
      <svg className={styles.ring} width="160" height="160" viewBox="0 0 160 160" aria-hidden="true">
        <circle className={styles.track} cx="80" cy="80" r={R} />
        {progress != null && (
          <circle
            className={styles.progress}
            cx="80"
            cy="80"
            r={R}
            strokeDasharray={C}
            strokeDashoffset={C - C * Math.max(0, Math.min(1, progress))}
          />
        )}
      </svg>
      <div className={compact ? `${styles.time} ${styles.compact}` : styles.time}>
        {time}
        {caption != null && <small>{caption}</small>}
      </div>
    </div>
  );
}
