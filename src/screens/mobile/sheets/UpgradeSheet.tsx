"use client";
import { useId, useState } from "react";
import { Button } from "@/components/ui";
import { useAuth } from "@/data/auth";
import { PLAN_ACCESS_MESSAGE } from "@/data/plan/types";
import { usePlanCheckout } from "@/data/plan/useUserPlan";
import {
  BILLING_LABEL,
  TRIAL_DAYS,
  billingCadenceLabel,
  priceLabel,
  pricePerPeriodLabel,
  yearlySavingsLabel,
} from "@/lib/payments/pricing";
import type { CheckoutBilling } from "@/lib/payments/types";
import { MobileScreenState } from "@/screens/mobile/shared/MobileScreenState";
import { Sheet } from "@/screens/mobile/sheets/Sheet";
import f from "./forms.module.css";
import styles from "./UpgradeSheet.module.css";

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
  const planName = useId();
  const auth = useAuth();
  const { access, retry, busy, notice, checkout } = usePlanCheckout(auth);
  const trial = TRIAL_DAYS > 0;
  const close = () => { if (!busy) onClose(); };

  if (access !== "free") {
    return (
      <Sheet
        open={open}
        onClose={close}
        title="Dayflow Pro"
        footer={access === "error" ? <Button onClick={retry}>다시 확인</Button> : undefined}
      >
        <MobileScreenState
          compact
          tone={access === "error" ? "error" : "status"}
          title={PLAN_ACCESS_MESSAGE[access]}
        />
      </Sheet>
    );
  }

  return (
    <Sheet
      open={open}
      onClose={close}
      title="Dayflow Pro"
      error={notice}
      footer={
        <Button
          variant="primary"
          size="lg"
          className={f.grow}
          disabled={busy}
          onClick={() => checkout(plan)}
        >
          {busy
            ? "결제 화면으로 이동 중…"
            : trial
              ? `${TRIAL_DAYS}일 무료 체험 시작`
              : `${pricePerPeriodLabel(plan)} 결제하기`}
        </Button>
      }
    >
      <div className={styles.plans} role="radiogroup" aria-label="결제 주기">
        {PLANS.map((p) => (
          <div key={p.id} className={styles.planOption}>
            <input
              id={`${planName}-${p.id}`}
              className={styles.planRadio}
              type="radio"
              name={planName}
              value={p.id}
              checked={plan === p.id}
              disabled={busy}
              onChange={() => setPlan(p.id)}
            />
            <label htmlFor={`${planName}-${p.id}`} className={styles.plan}>
              <span className={styles.planHead}>
                {BILLING_LABEL[p.id]}
                {p.best && <span className={styles.best}>추천</span>}
              </span>
              <span className={styles.planPrice}>{priceLabel(p.id)}</span>
              <span className={styles.planSub}>{p.sub}</span>
            </label>
          </div>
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
