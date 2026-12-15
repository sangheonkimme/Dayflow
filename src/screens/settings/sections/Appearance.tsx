import { Icon } from "@/components/Icon";
import styles from "@/screens/settings/SettingsPage.module.css";
import { SettingRow } from "@/screens/settings/SettingRow";
import { ToggleSwitch } from "@/screens/settings/ToggleSwitch";
import type { SetPreference } from "@/data/preferences";
import type { AccentColor, Tweaks } from "@/types";

// 포인트 컬러 견본 — app/dashboard/layout.tsx 가 고른 값을 --yellow 에 넣는다.
const ACCENTS: ReadonlyArray<{ id: AccentColor; c: string; label: string }> = [
  { id: "yellow", c: "#ffe27a", label: "노랑" },
  { id: "coral", c: "#ffb38a", label: "코랄" },
  { id: "mint", c: "#b9e7c9", label: "민트" },
  { id: "lilac", c: "#d4c1f0", label: "라일락" },
];

export interface AppearanceSectionProps {
  tweaks: Tweaks;
  setTweak: SetPreference;
}

export const AppearanceSection = ({ tweaks, setTweak }: AppearanceSectionProps) => {
  return (
    <>
      <div className={styles.group}>
        <h3>테마</h3>
        <SettingRow label="다크 모드" sub="저녁 작업에 편한 어두운 테마">
          <ToggleSwitch
            label="다크 모드"
            on={!!tweaks.dark}
            onChange={(v) => setTweak("dark", v)}
          />
        </SettingRow>
        <SettingRow label="포인트 컬러" sub="형광펜·선택 표시 같은 강조 요소에 적용돼요">
          <div className={styles.swatches} role="group" aria-label="포인트 컬러">
            {ACCENTS.map((a) => (
              <button
                key={a.id}
                type="button"
                className={
                  styles.accSwatch + (tweaks.accent === a.id ? " " + styles.on : "")
                }
                style={{ background: a.c }}
                aria-label={a.label}
                aria-pressed={tweaks.accent === a.id}
                title={a.label}
                onClick={() => setTweak("accent", a.id)}
              >
                {tweaks.accent === a.id && <Icon name="check" size={14} />}
              </button>
            ))}
          </div>
        </SettingRow>
        <SettingRow label="미니 달력 표시" sub="홈 아래쪽에 이번 달 달력을 보여줘요">
          <ToggleSwitch
            label="미니 달력 표시"
            on={tweaks.showCalendar !== false}
            onChange={(v) => setTweak("showCalendar", v)}
          />
        </SettingRow>
      </div>

      <div className={styles.group}>
        <h3>글자</h3>
        <SettingRow label="글자 크기" sub="앱 전체 기준" comingSoon>
          <select className={styles.setInput} defaultValue="m" aria-label="글자 크기">
            <option value="s">작게</option>
            <option value="m">보통</option>
            <option value="l">크게</option>
          </select>
        </SettingRow>
      </div>
    </>
  );
};
