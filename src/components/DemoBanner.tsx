// 데모(mock) 모드일 때 화면 상단에 표시되는 배너.
// "시작하기" 클릭 시 live 모드로 전환 → 인증 화면으로 이동.

import { Icon } from "@/components/Icon";
import { Button } from "@/components/ui";
import { useDataModeStore } from "@/store/dataMode";
import styles from "./DemoBanner.module.css";

export const DemoBanner = () => {
  const mode = useDataModeStore((s) => s.mode);
  const setMode = useDataModeStore((s) => s.setMode);

  if (mode !== "mock") return null;

  return (
    <div className={styles.banner}>
      <p className={styles.text}>
        <b className={styles.title}>데모 데이터를 보고 있어요</b> · 둘러보고
        마음에 들면 시작해보세요
      </p>
      <Button
        variant="primary"
        size="sm"
        className={styles.cta}
        onClick={() => setMode("live")}
      >
        시작하기
        <Icon name="arrow" size={16} />
      </Button>
    </div>
  );
};
