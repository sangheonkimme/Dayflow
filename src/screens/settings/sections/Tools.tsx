import styles from "@/screens/settings/SettingsPage.module.css";
import { SettingRow } from "@/screens/settings/SettingRow";
import { ToggleSwitch } from "@/screens/settings/ToggleSwitch";

// 타이머·스티커 기본값은 아직 저장하는 곳이 없어 "준비중" 이다.
export const ToolsSection = () => {
  return (
    <>
      <div className={styles.group}>
        <h3>포모도로 기본값</h3>
        <SettingRow label="집중 시간 (분)" comingSoon>
          <input className={styles.setInput} type="number" defaultValue="25" aria-label="집중 시간 (분)" />
        </SettingRow>
        <SettingRow label="짧은 휴식 (분)" comingSoon>
          <input className={styles.setInput} type="number" defaultValue="5" aria-label="짧은 휴식 (분)" />
        </SettingRow>
        <SettingRow label="긴 휴식 (분)" comingSoon>
          <input className={styles.setInput} type="number" defaultValue="15" aria-label="긴 휴식 (분)" />
        </SettingRow>
        <SettingRow label="자동으로 다음 세션 시작" comingSoon>
          <ToggleSwitch label="자동으로 다음 세션 시작" on={false} />
        </SettingRow>
      </div>
      <div className={styles.group}>
        <h3>스티커 메모</h3>
        <SettingRow label="새 메모 기본 색상" comingSoon>
          <select className={styles.setInput} defaultValue="yellow" aria-label="새 메모 기본 색상">
            <option value="yellow">노랑</option>
            <option value="pink">분홍</option>
            <option value="blue">파랑</option>
          </select>
        </SettingRow>
      </div>
    </>
  );
};
