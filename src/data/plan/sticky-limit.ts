import type { PlanTier } from "./types";

export const STICKY_LIMIT = { free: 3, pro: 12 } as const satisfies Record<PlanTier, number>;

export function stickyQuota(count: number, tier: PlanTier) {
  const limit = STICKY_LIMIT[tier];
  const canAdd = count < limit;
  const message = count > limit
    ? `기존 스티커는 계속 수정할 수 있어요. ${limit}장 미만이 되면 새로 붙일 수 있어요.`
    : !canAdd
      ? `스티커는 최대 ${limit}장까지 붙일 수 있어요.`
      : "";
  return { limit, canAdd, message };
}
