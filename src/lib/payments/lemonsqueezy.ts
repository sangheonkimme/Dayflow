import "server-only";
// LemonSqueezy 체크아웃 세션 생성. 서버 전용(API 키 비공개).
// custom.user_id 로 Supabase user id 를 실어보내면, 결제 완료 webhook 의
// meta.custom_data.user_id 로 회수해 plan 을 갱신한다(plan-sync).
import { parseCheckoutUrl } from "./checkout-url";
import type { CheckoutBilling } from "./types";

export type CreateCheckoutResult =
  | { ok: true; url: string }
  | { ok: false; reason: "not_configured" | "api_error" };

/** 기본은 운영. 설정 오타가 실제 결제 요청으로 이어지지 않게 한다. */
export function lemonTestMode(): boolean | null {
  const value = process.env.LEMONSQUEEZY_TEST_MODE;
  if (!value || value === "0") return false;
  return value === "1" ? true : null;
}

// 선택한 주기의 상품만 허용한다. 두 주기에 같은 상품이 설정돼도 체크아웃을 막는다.
function variantFor(billing: CheckoutBilling): string | undefined {
  const monthly = process.env.LEMONSQUEEZY_VARIANT_ID;
  const yearly = process.env.LEMONSQUEEZY_VARIANT_ID_YEARLY;
  if (yearly === monthly) return undefined;
  return billing === "year" ? yearly : monthly;
}

export async function createLemonSqueezyCheckout(opts: {
  userId: string;
  email?: string;
  billing: CheckoutBilling;
  redirectUrl: string;
}): Promise<CreateCheckoutResult> {
  const testMode = lemonTestMode();
  const apiKey = process.env.LEMONSQUEEZY_API_KEY;
  const storeId = process.env.LEMONSQUEEZY_STORE_ID;
  const variantId = variantFor(opts.billing);
  if (
    testMode === null || !apiKey || !storeId || !/^[1-9]\d*$/.test(storeId) || !variantId || !/^[1-9]\d*$/.test(variantId) ||
    !Number.isSafeInteger(Number(variantId)) ||
    !process.env.LEMONSQUEEZY_WEBHOOK_SECRET || !process.env.SUPABASE_SERVICE_ROLE_KEY
  ) {
    return { ok: false, reason: "not_configured" };
  }

  const res = await fetch("https://api.lemonsqueezy.com/v1/checkouts", {
    method: "POST",
    headers: {
      Accept: "application/vnd.api+json",
      "Content-Type": "application/vnd.api+json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      data: {
        type: "checkouts",
        attributes: {
          test_mode: testMode,
          checkout_data: {
            email: opts.email,
            // LS custom 값은 문자열로 전달 → webhook 에서 문자열로 회수.
            custom: { user_id: opts.userId },
          },
          product_options: {
            redirect_url: opts.redirectUrl,
            enabled_variants: [Number(variantId)],
          },
        },
        relationships: {
          store: { data: { type: "stores", id: storeId } },
          variant: { data: { type: "variants", id: variantId } },
        },
      },
    }),
  }).catch(() => null);

  if (!res?.ok) return { ok: false, reason: "api_error" };

  const json = (await res.json().catch(() => null)) as null | {
    data?: { attributes?: { url?: string; test_mode?: boolean } };
  };
  const target = parseCheckoutUrl(json?.data?.attributes?.url);
  if (!target || json?.data?.attributes?.test_mode !== testMode) {
    return { ok: false, reason: "api_error" };
  }
  return { ok: true, url: target.href };
}
