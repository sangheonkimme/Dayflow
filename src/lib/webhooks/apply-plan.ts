import "server-only";
import { NextResponse } from "next/server";
import type { PlanTier } from "@/data/plan/types";
import { setUserPlan } from "@/lib/payments/plan-sync";
import { claimWebhookEvent, releaseWebhookEvent, type WebhookProvider } from "./dedup";
import { parseEventTime } from "./event-time";

interface PlanEvent {
  provider: WebhookProvider;
  eventId: string;
  eventType: string;
  updatedAt: unknown;
  userId: unknown;
  tier: PlanTier;
}

/** 서명과 상품 확인이 끝난 이벤트만 전달한다. 시각 확인은 중복 선점보다 먼저 한다. */
export async function applyPlanEvent(event: PlanEvent) {
  const { provider, eventId, eventType, tier, userId } = event;
  const eventAt = parseEventTime(event.updatedAt);
  if (!eventAt) {
    return NextResponse.json({ error: "invalid_event_time" }, { status: 400 });
  }
  if (typeof userId !== "string" || !userId.trim()) {
    console.warn(`[webhook:${provider}] ${eventType} skipped: no_user`);
    return NextResponse.json({ received: true });
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  }

  const key = { provider, eventId };
  const claim = await claimWebhookEvent({ ...key, eventType });
  if (claim === "duplicate") return NextResponse.json({ received: true, duplicate: true });
  if (claim === "unavailable") return NextResponse.json({ error: "dedup_unavailable" }, { status: 503 });

  try {
    const result = await setUserPlan(userId, tier, eventAt);
    if (result.ok) return NextResponse.json({ received: true });
    if (result.reason === "stale" || result.reason === "no_user") {
      console.warn(`[webhook:${provider}] ${eventType} skipped: ${result.reason}`);
      return NextResponse.json({ received: true });
    }
  } catch {
    console.error(`[webhook:${provider}] ${eventType} plan update failed`);
  }
  await releaseWebhookEvent(key);
  return NextResponse.json({ error: "db_error" }, { status: 500 });
}
