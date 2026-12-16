import { useState } from "react";
import { billingRule, billingDayLimit } from "@/lib/subscription-billing";
import type { SubCycle, Subscription } from "@/types";

export function useSubscriptionBilling(sub?: Subscription | null) {
  const initial = sub && billingRule(sub);
  const [cycle, setCycle] = useState<SubCycle>(sub?.cycle ?? "월");
  const [month, setMonth] = useState(() => initial?.month ?? new Date().getMonth() + 1);
  const [preferredDay, setDay] = useState(() => initial?.day ?? new Date().getDate());

  // 31일에서 2월로 옮겼다가 다시 돌아오면 원래 선택을 복원한다.
  const limit = billingDayLimit(cycle, month);
  const day = Math.min(preferredDay, limit);
  const next = cycle === "년"
    ? `${String(month).padStart(2, "0")}.${String(day).padStart(2, "0")}`
    : undefined;
  const hint = cycle === "월" && day > 28
    ? `${day}일이 없는 달은 건너뛰어요.`
    : month === 2 && day === 29 ? "평년에는 2월 28일, 윤년에는 2월 29일로 계산해요." : undefined;

  return { cycle, setCycle, month, setMonth, day, setDay, next, limit, hint };
}
