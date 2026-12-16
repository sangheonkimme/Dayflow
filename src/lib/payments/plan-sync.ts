import "server-only";
// 결제 webhook 이 사용자 플랜을 갱신하는 공용 진입점. Toss·LemonSqueezy 두 라우트가 공유.
// service-role 로 RLS 우회하므로, userId 는 반드시 검증된 결제사 payload 의 custom_data 에서만 온다.
import { getAdminClient } from "@/lib/supabase/admin";
import type { PlanTier } from "@/data/plan/types";

export type PlanSyncResult =
  | { ok: true }
  | {
      ok: false;
      reason: "not_configured" | "no_user" | "db_error" | "stale";
    };

/** 결제사 발생 시각이 현재 플랜보다 오래된 변경은 한 번의 조건부 UPDATE로 제외한다. */
export async function setUserPlan(
  userId: string | null | undefined,
  tier: PlanTier,
  eventAt: Date,
): Promise<PlanSyncResult> {
  if (!userId) return { ok: false, reason: "no_user" };

  const admin = getAdminClient();
  if (!admin) return { ok: false, reason: "not_configured" };

  const stamp = eventAt.toISOString();

  const query = admin
    .from("profiles")
    .update({ plan: tier, plan_updated_at: stamp })
    .eq("id", userId)
    .or(`plan_updated_at.is.null,plan_updated_at.lte.${stamp}`);

  const { data, error } = await query.select("id");
  if (error || !Array.isArray(data)) return { ok: false, reason: "db_error" };

  // 워터마크 가드가 걸린 경우에만 0행이 의미를 갖는다. stale(정상 동작)과
  // 존재하지 않는 user(알람 대상)는 대응이 다르므로 한 번 더 조회해 구분한다.
  // 0행 경로는 드물어 추가 왕복 비용이 문제되지 않는다.
  if (data.length === 0) {
    const { data: profile, error: lookupError } = await admin
      .from("profiles")
      .select("id")
      .eq("id", userId)
      .maybeSingle();
    if (lookupError) return { ok: false, reason: "db_error" };
    return { ok: false, reason: profile ? "stale" : "no_user" };
  }

  return { ok: true };
}
