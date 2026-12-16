import type { QueryClient } from "@tanstack/react-query";
import type { UserPlan } from "@/data/plan/types";
import { queryKeys } from "@/server/keys";

const RETRY_MS = [2000, 5000, 10000, 20000, 30000];

/** 웹훅이 도착하기까지 플랜 조회 화면이 열려 있지 않아도 다시 확인한다. */
export function refreshPlanAfterCheckout(
  client: QueryClient,
  fetchPlan: () => Promise<UserPlan>,
  onSettled: () => void,
) {
  let active = true;

  const stop = () => {
    active = false;
    timers.forEach(clearTimeout);
  };

  const refresh = async (lastCheck = false) => {
    if (!active) return;
    let confirmed = false;
    try {
      const plan = await client.fetchQuery({
        queryKey: queryKeys.userPlan,
        queryFn: fetchPlan,
        staleTime: 0,
        retry: false,
      });
      confirmed = plan.tier === "pro";
    } catch {
      // 조회 실패 후에도 예약된 다음 확인을 진행한다.
    }
    if (active && (confirmed || lastCheck)) {
      stop();
      onSettled();
    }
  };

  const timers = RETRY_MS.map((delay, index) =>
    setTimeout(() => void refresh(index === RETRY_MS.length - 1), delay),
  );
  void refresh();
  return stop;
}
