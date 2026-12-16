import { Icon } from "@/components/Icon";
import { Button, IconButton } from "@/components/ui";
import styles from "./MonthNavigation.module.css";

interface MonthNavigationProps {
  label: string;
  onPrevious: () => void;
  onNext: () => void;
  onToday?: () => void;
}

export function MonthNavigation({ label, onPrevious, onNext, onToday }: MonthNavigationProps) {
  return (
    <div className={styles.nav} role="group" aria-label="월 이동">
      <IconButton size="sm" aria-label="이전 달" onClick={onPrevious}>
        <Icon name="chevronLeft" />
      </IconButton>
      <span className={styles.label} aria-live="polite">{label}</span>
      <IconButton size="sm" aria-label="다음 달" onClick={onNext}>
        <Icon name="chevronRight" />
      </IconButton>
      {onToday && (
        <Button size="sm" variant="ghost" onClick={onToday}>
          오늘
        </Button>
      )}
    </div>
  );
}
