import styles from "@/screens/settings/SettingsPage.module.css";

export interface ToggleSwitchProps {
  on: boolean;
  /** 없으면 보여주기 전용(준비중 행) — 눌러도 아무 값도 바뀌지 않는다 */
  onChange?: (next: boolean) => void;
  /** 화면 낭독기용 이름. 행 라벨과 같은 문구를 준다 */
  label: string;
}

// 환경설정용 on/off 스위치 (controlled)
export function ToggleSwitch({ on, onChange, label }: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={styles.toggle + (on ? " " + styles.on : "")}
      onClick={() => onChange?.(!on)}
    >
      <span className={styles.toggleThumb} />
    </button>
  );
}
