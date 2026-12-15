import type { ReactNode } from "react";
import styles from "./SettingRow.module.css";
import page from "./SettingsPage.module.css";

export interface SettingRowProps {
  label: ReactNode;
  sub?: ReactNode;
  /** 아직 저장 로직이 없는 항목 — "준비중" 배지 + 컨트롤 비활성 처리 */
  comingSoon?: boolean;
  children?: ReactNode;
}

// 환경설정 한 줄 — 라벨 + 보조설명 + 우측 컨트롤
export function SettingRow({ label, sub, comingSoon, children }: SettingRowProps) {
  return (
    <div className={page.settingRow}>
      <div className={page.settingLabel}>
        {comingSoon ? (
          <div className={styles.labelRow}>
            <b>{label}</b>
            <span className={styles.badge}>준비중</span>
          </div>
        ) : (
          <b>{label}</b>
        )}
        {sub && <small>{sub}</small>}
      </div>
      <div className={page.settingControl}>
        {comingSoon ? (
          <fieldset className={styles.control} disabled>
            {children}
          </fieldset>
        ) : (
          children
        )}
      </div>
    </div>
  );
}
