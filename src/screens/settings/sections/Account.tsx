"use client";
import styles from "@/screens/settings/SettingsPage.module.css";
import { useUserPlan } from "@/data/plan/useUserPlan";
import { useCheckout } from "@/lib/payments/useCheckout";
import { priceCompactLabel } from "@/lib/payments/pricing";

export const AccountSection = () => {
  const { isPro, isLoading } = useUserPlan();
  const { busy, notice, start } = useCheckout();

  return (
    <div className={styles.group}>
      <h3>현재 플랜</h3>

      {isLoading ? (
        <div className={styles.planCard} role="status">
          <span className={styles.planDesc}>플랜을 확인하고 있어요…</span>
        </div>
      ) : isPro ? (
        <div className={`${styles.planCard} ${styles.pro}`}>
          <div>
            <b className={styles.planName}>Pro 플랜</b>
            <div className={styles.planDesc}>무제한 기록 · 광고 제거 · 우선 지원</div>
          </div>
          <span className="tag">이용 중</span>
        </div>
      ) : (
        <div className={styles.planCard}>
          <div>
            <b className={styles.planName}>무료 플랜</b>
            <div className={styles.planDesc}>스티커 3개 · 기본 도구</div>
          </div>
          <button
            type="button"
            className="timer-btn primary"
            onClick={() => start("year")}
            disabled={busy}
          >
            {busy ? "이동 중…" : `Pro로 업그레이드 — ${priceCompactLabel("year")}`}
          </button>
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
