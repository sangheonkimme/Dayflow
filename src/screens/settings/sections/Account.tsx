"use client";
import { STICKY_LIMIT } from "@/data/plan/sticky-limit";
import styles from "@/screens/settings/SettingsPage.module.css";
import { useAuth } from "@/data/auth";
import { PLAN_ACCESS_MESSAGE } from "@/data/plan/types";
import { usePlanCheckout } from "@/data/plan/useUserPlan";
import { priceCompactLabel } from "@/lib/payments/pricing";
import { Button } from "@/components/ui";

export const AccountSection = () => {
  const auth = useAuth();
  const { access, retry, busy, notice, checkout } = usePlanCheckout(auth);

  return (
    <div className={styles.group}>
      <h3>현재 플랜</h3>

      {access === "pro" ? (
        <div className={`${styles.planCard} ${styles.pro}`}>
          <div>
            <b className={styles.planName}>Pro 플랜</b>
            <p className={styles.planDesc}>스티커 최대 {STICKY_LIMIT.pro}장</p>
          </div>
          <span className="tag">이용 중</span>
        </div>
      ) : access === "free" ? (
        <div className={styles.planCard}>
          <div>
            <b className={styles.planName}>무료 플랜</b>
            <p className={styles.planDesc}>스티커 최대 {STICKY_LIMIT.free}장 · Pro는 {STICKY_LIMIT.pro}장</p>
          </div>
          <Button
            variant="primary"
            onClick={() => checkout("year")}
            disabled={busy}
          >
            {busy ? "이동 중…" : `Pro로 업그레이드 — ${priceCompactLabel("year")}`}
          </Button>
        </div>
      ) : (
        <div className={styles.planCard}>
          <span className={styles.planDesc} role={access === "error" ? "alert" : "status"}>
            {PLAN_ACCESS_MESSAGE[access]}
          </span>
          {access === "error" && <Button onClick={retry}>다시 확인</Button>}
        </div>
      )}

      {notice && (
        <div className={styles.status} role="status">
          {notice}
        </div>
      )}
    </div>
  );
};
