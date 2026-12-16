// Lemon Squeezy 구독 및 주문 이벤트를 검증하고 플랜을 동기화한다.
import { NextResponse } from "next/server";
import { verifyHmacSha256 } from "@/lib/webhooks/verify";
import { eventIdFrom } from "@/lib/webhooks/dedup";
import { applyPlanEvent } from "@/lib/webhooks/apply-plan";
import { parseEventTime } from "@/lib/webhooks/event-time";
import { lemonTestMode } from "@/lib/payments/lemonsqueezy";
import type { PlanTier } from "@/data/plan/types";

export const runtime = "nodejs";

const SIGNATURE_HEADER = "x-signature";

interface LemonSqueezyWebhookEvent {
  meta?: {
    event_name?: string;
    custom_data?: Record<string, unknown>;
    /** 일부 payload 에만 실린다. 없으면 raw body 해시로 대체. */
    webhook_id?: string;
  };
  data?: {
    type?: string;
    attributes?: {
      test_mode?: boolean;
      ends_at?: string;
      store_id?: number;
      variant_id?: number;
      first_order_item?: { variant_id?: number };
      status?: string;
      /**
       * 리소스(subscription/order)의 마지막 변경 시각. ISO 8601 UTC.
       * LS 의 모든 API 리소스가 공통으로 싣는 필드라 이벤트 발생 시각의 대용으로 쓴다.
       * @see https://docs.lemonsqueezy.com/api/subscriptions
       */
      updated_at?: string;
    };
  };
}

// 결제 성공·실패 알림의 status는 청구서 상태다. 구독 상태로 해석하지 않는다.
function planForEvent(event: LemonSqueezyWebhookEvent): PlanTier | null {
  const name = event.meta?.event_name;
  const attrs = event.data?.attributes;
  if (!attrs || typeof name !== "string") return null;
  const isOrder = name === "order_created" && event.data?.type === "orders";
  if (!isOrder && (!name.startsWith("subscription_") || event.data?.type !== "subscriptions")) {
    return null;
  }

  const variant = isOrder ? attrs.first_order_item?.variant_id : attrs.variant_id;
  const variants = [process.env.LEMONSQUEEZY_VARIANT_ID, process.env.LEMONSQUEEZY_VARIANT_ID_YEARLY];
  if (String(attrs.store_id) !== process.env.LEMONSQUEEZY_STORE_ID ||
      !variant || !variants.includes(String(variant))) return null;
  if (isOrder) return attrs.status === "paid" ? "pro" : null;

  switch (attrs.status) {
    case "active":
    case "on_trial":
    case "past_due":
      return "pro";
    case "cancelled": {
      const end = parseEventTime(attrs.ends_at);
      if (!end) return null;
      return end.getTime() > Date.now() ? "pro" : "free";
    }
    case "expired":
    case "paused":
    case "unpaid":
      return "free";
    default:
      return null;
  }
}

export async function POST(req: Request) {
  const secret = process.env.LEMONSQUEEZY_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "webhook not configured" },
      { status: 503 },
    );
  }

  const rawBody = await req.text();
  const signature = req.headers.get(SIGNATURE_HEADER) ?? "";
  if (!verifyHmacSha256(rawBody, secret, signature)) {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  let event: LemonSqueezyWebhookEvent;
  try {
    event = JSON.parse(rawBody) as LemonSqueezyWebhookEvent;
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  if (!event || typeof event.meta?.event_name !== "string") {
    return NextResponse.json({ error: "invalid event" }, { status: 400 });
  }
  if (!process.env.LEMONSQUEEZY_STORE_ID ||
      !(process.env.LEMONSQUEEZY_VARIANT_ID || process.env.LEMONSQUEEZY_VARIANT_ID_YEARLY)) {
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  }
  const tier = planForEvent(event);
  if (!tier) return NextResponse.json({ received: true });
  const mode = lemonTestMode();
  if (mode === null) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  const attrs = event.data?.attributes;
  if (typeof attrs?.test_mode !== "boolean") {
    return NextResponse.json({ error: "missing_mode" }, { status: 400 });
  }
  if (attrs.test_mode !== mode) return NextResponse.json({ received: true, ignored: true });
  return applyPlanEvent({
    provider: "lemonsqueezy",
    eventId: eventIdFrom(event.meta.webhook_id, rawBody),
    eventType: event.meta.event_name,
    updatedAt: attrs.updated_at,
    userId: event.meta.custom_data?.user_id,
    tier,
  });
}
