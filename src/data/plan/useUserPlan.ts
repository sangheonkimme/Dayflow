"use client";
// useUserPlan — 클라 측 사용자 플랜 조회 훅 (React Query only, Zustand 캐시 없음).
import { useQuery } from "@tanstack/react-query";
import type { AuthView } from "@/data/auth";
import { useCheckout } from "@/lib/payments/useCheckout";
import type { CheckoutBilling } from "@/lib/payments/types";
import { createClient } from "@/lib/supabase/client";
import { queryKeys } from "@/server/keys";
import { useDataModeStore } from "@/store/dataMode";
import { DEFAULT_USER_PLAN, getPlanAccess, requirePlanRow, type UserPlan } from "./types";

// Supabase env 미설정(mock/guest) 시엔 네트워크 호출 없이 free 로 폴백.
const SUPABASE_CONFIGURED = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);

export async function fetchUserPlanClient(): Promise<UserPlan> {
  const supabase = createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error("플랜을 확인할 계정이 없습니다.");

  const { data, error } = await supabase
    .from("profiles")
    .select("plan, plan_updated_at")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw error;
  return requirePlanRow(data);
}

export interface UseUserPlanResult {
  plan: UserPlan;
  isPro: boolean;
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
}

function usePlanQuery(enabled = SUPABASE_CONFIGURED) {
  return useQuery({
    queryKey: queryKeys.userPlan,
    queryFn: fetchUserPlanClient,
    enabled,
    staleTime: 5 * 60_000, // 플랜은 자주 안 바뀜 — 5분 신선.
  });
}

export function useUserPlan(): UseUserPlanResult {
  const query = usePlanQuery();
  const plan = query.data ?? DEFAULT_USER_PLAN;
  return {
    plan,
    isPro: plan.tier === "pro",
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: () => void query.refetch(),
  };
}

type PlanAccount = Pick<AuthView, "status" | "user">;

export function usePlanAccess({ status, user }: PlanAccount) {
  const mode = useDataModeStore((state) => state.mode);
  const configured = mode === "live" && SUPABASE_CONFIGURED;
  const liveAccount = configured && status === "authed" && !!user;
  const query = usePlanQuery(liveAccount);
  const access = getPlanAccess({
    liveAccount,
    checkingAccount: configured && status === "unknown",
    tier: query.data?.tier,
    fetching: query.isFetching,
    error: query.isError,
  });

  return { access, liveAccount, retry: () => void query.refetch() };
}

export function usePlanCheckout(account: PlanAccount) {
  const { access, retry } = usePlanAccess(account);
  const { busy, notice, start } = useCheckout(retry);
  const checkout = (billing: CheckoutBilling) => {
    if (access === "free") void start(billing);
  };

  return { access, retry, busy, notice, checkout };
}
