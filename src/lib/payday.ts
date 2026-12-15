import type { Tweaks } from "@/types";

/** 환경설정에서 "매월 고정일" 을 골랐지만 날짜를 아직 안 적었을 때 보여주는 값 */
export const DEFAULT_PAYDAY = 25;

/**
 * 환경설정(가계부 설정 → 월급일)이 정한 월급일의 "일".
 * 설정하지 않았으면 null — 화면은 급여 입금 기록으로 추정한다.
 * 말일은 31 을 돌려준다. 그 달에 31일이 없으면 쓰는 쪽에서 말일로 맞춘다.
 */
export function preferredPayday(
  tweaks: Pick<Tweaks, "paydayType" | "payday">,
): number | null {
  switch (tweaks.paydayType) {
    case "fixed": {
      const day = Math.round(Number(tweaks.payday ?? DEFAULT_PAYDAY));
      return Number.isFinite(day) ? Math.min(31, Math.max(1, day)) : DEFAULT_PAYDAY;
    }
    case "lastDay":
      return 31;
    case "firstDay":
      return 1;
    default:
      return null;
  }
}
