"use client";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { Button } from "@/components/ui";
import { useCheckout } from "@/lib/payments/useCheckout";
import {
  BILLING_LABEL,
  TRIAL_DAYS,
  billingCadenceLabel,
  priceLabel,
  pricePerPeriodLabel,
  yearlySavingsLabel,
} from "@/lib/payments/pricing";
import type { CheckoutBilling } from "@/lib/payments/types";
import { Sheet } from "@/screens/mobile/sheets/Sheet";
import f from "./forms.module.css";
import styles from "./UpgradeSheet.module.css";

// Pro 업그레이드. 가격·체험 문구는 lib/payments/pricing 단일 소스, 결제는 useCheckout().start.
// 혜택 문구는 PC 설정 > 계정 과 같은 세 가지만 적는다(없는 기능을 약속하지 않는다).

const FEATURES: ReadonlyArray<{ icon: string; title: string; sub: string }> = [
  { icon: "sparkle", title: "무제한 기록", sub: "거래 · 일정 · 메모를 한도 없이" },
  { icon: "check", title: "광고 없는 화면", sub: "기록에만 집중할 수 있어요" },
  { icon: "user", title: "우선 지원", sub: "문의에 먼저 답해 드려요" },
];

const PLANS: ReadonlyArray<{ id: CheckoutBilling; sub: string; best: boolean }> = [
  { id: "month", sub: billingCadenceLabel("month"), best: false },
  { id: "year", sub: yearlySavingsLabel(), best: true },
];

export interface UpgradeSheetProps {
  open: boolean;
  onClose: () => void;
}

export function UpgradeSheet({ open, onClose }: UpgradeSheetProps) {
  const [plan, setPlan] = useState<CheckoutBilling>("year");
  const { busy, notice, start } = useCheckout();
  const trial = TRIAL_DAYS > 0;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Dayflow Pro"
      description="기록을 멈추지 않게 도와드릴게요"
      error={notice}
      footer={
        <Button
          variant="primary"
          size="lg"
          className={f.grow}
          disabled={busy}
          onClick={() => void start(plan)}
        >
          {busy
            ? "결제 화면으로 이동 중…"
            : trial
              ? `${TRIAL_DAYS}일 무료 체험 시작`
              : `${pricePerPeriodLabel(plan)} 결제하기`}
        </Button>
      }
    >
      <ul className={styles.features}>
        {FEATURES.map((it) => (
          <li key={it.title} className={styles.feature}>
            <span className={styles.featureIco} aria-hidden="true">
              <Icon name={it.icon} size={18} />
            </span>
            <span className={styles.featureText}>
              <b>{it.title}</b>
              <small>{it.sub}</small>
            </span>
          </li>
        ))}
      </ul>

      <div className={styles.plans} role="radiogroup" aria-label="결제 주기">
        {PLANS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={plan === p.id}
            className={styles.plan}
            onClick={() => setPlan(p.id)}
          >
            <span className={styles.planHead}>
              {BILLING_LABEL[p.id]}
              {p.best && <span className={styles.best}>추천</span>}
            </span>
            <span className={styles.planPrice}>{priceLabel(p.id)}</span>
            <span className={styles.planSub}>{p.sub}</span>
          </button>
        ))}
      </div>

      <p className={styles.fine}>
        {trial
          ? `${TRIAL_DAYS}일 체험이 끝나면 ${pricePerPeriodLabel(plan)} 자동 결제돼요. 언제든 해지할 수 있어요.`
          : `${pricePerPeriodLabel(plan)} 자동 결제돼요. 언제든 해지할 수 있어요.`}
      </p>
    </Sheet>
  );
}
