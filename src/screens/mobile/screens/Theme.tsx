import { Icon } from "@/components/Icon";
import { Segmented } from "@/components/ui";
import { ACCENT_OPTIONS } from "@/data/lookups";
import { usePreferences } from "@/data/preferences";
import { SubHeader } from "@/screens/mobile/shared/SubHeader";
import styles from "./Theme.module.css";

const MODE_OPTIONS = [
  { value: "light", label: "밝게" },
  { value: "dark", label: "어둡게" },
] as const;

/**
 * 테마 · 모양 — 실제로 앱에 반영되는 두 가지(다크 모드, 포인트 컬러)만 둔다.
 * usePreferences 에 저장되고, dashboard layout 이 body.dark / --yellow 에 바로 반영한다.
 * (PC 설정 > 화면 과 같은 값)
 */
export const ThemeScreen = ({ onBack }: { onBack: () => void }) => {
  const [tweaks, setTweak] = usePreferences();

  return (
    <div className={styles.wrap}>
      <SubHeader title="테마 · 모양" onBack={onBack} />

      <section className={styles.group}>
        <h2 id="m-theme-mode" className={styles.title}>
          화면 모드
        </h2>
        <Segmented
          aria-labelledby="m-theme-mode"
          block
          size="lg"
          value={tweaks.dark ? "dark" : "light"}
          onChange={(v) => setTweak("dark", v === "dark")}
          options={MODE_OPTIONS}
        />
      </section>

      <section className={styles.group}>
        <h2 id="m-theme-accent" className={styles.title}>
          포인트 컬러
        </h2>
        <p className={styles.sub}>형광펜·선택 표시 같은 강조 요소에 적용돼요.</p>
        <div className={styles.swatches} role="group" aria-labelledby="m-theme-accent">
          {ACCENT_OPTIONS.map((a) => {
            const on = tweaks.accent === a.id;
            return (
              <button
                key={a.id}
                type="button"
                className={styles.swatch}
                aria-pressed={on}
                onClick={() => setTweak("accent", a.id)}
              >
                <span className={styles.chip} style={{ background: a.c }} aria-hidden="true">
                  {on && <Icon name="check" size={16} />}
                </span>
                {a.label}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
