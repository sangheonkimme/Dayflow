"use client";

import { useEffect } from "react";
import { fetchUserPlanClient } from "@/data/plan/useUserPlan";
import { refreshPlanAfterCheckout } from "@/lib/payments/checkout-return";
import { queryClient } from "@/lib/query-client";
import { useDataModeStore } from "@/store/dataMode";

export function UpgradeReturnWatcher() {
  const mode = useDataModeStore((state) => state.mode);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (
      url.searchParams.get("upgraded") !== "1" || mode !== "live" ||
      !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    ) return;

    return refreshPlanAfterCheckout(queryClient, fetchUserPlanClient, () => {
      const current = new URL(window.location.href);
      if (current.searchParams.get("upgraded") !== "1") return;
      current.searchParams.delete("upgraded");
      window.history.replaceState(window.history.state, "", current);
    });
  }, [mode]);

  return null;
}
