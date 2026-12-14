import type { ReactNode } from "react";
import { Icon } from "@/components/Icon";
import styles from "@/screens/mobile/mobile.module.css";

/** 스택 화면 머리줄 — 뒤로 버튼 + 제목(h1) + 오른쪽 액션. */
export const SubHeader = ({
  title,
  onBack,
  action,
}: {
  title: ReactNode;
  onBack: () => void;
  action?: ReactNode;
}) => (
  <header className={styles.dfmSubHead}>
    <button
      type="button"
      className={styles.dfmIconBtn}
      onClick={onBack}
      aria-label="뒤로"
    >
      <Icon name="chevronLeft" size={20} />
    </button>
    <h1 className={styles.dfmSubTitle}>{title}</h1>
    {action}
  </header>
);
