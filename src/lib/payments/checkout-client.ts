"use client";
// 클라 측 체크아웃 시작. UpgradeSheet(모바일)·Account(설정)에서 공용으로 호출.
// 성공 시 결제사 hosted checkout URL 반환 → 호출부가 redirect.
import { parseCheckoutUrl } from "./checkout-url";
import type { CheckoutBilling } from "./types";

export type StartCheckoutResult =
  | { ok: true; url: string }
  | { ok: false; status: number; reason: string };

export async function startCheckout(
  billing: CheckoutBilling,
): Promise<StartCheckoutResult> {
  let res: Response;
  try {
    res = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ billing }),
    });
  } catch {
    return { ok: false, status: 0, reason: "network" };
  }

  if (!res.ok) {
    const reason = await res
      .json()
      .then((body: { error?: unknown } | null) => body?.error)
      .catch(() => undefined);
    return { ok: false, status: res.status, reason: typeof reason === "string" ? reason : "error" };
  }

  const json: { url?: unknown } | null = await res.json().catch(() => null);
  const url = parseCheckoutUrl(json?.url);
  if (!url) return { ok: false, status: res.status, reason: "no_url" };
  return { ok: true, url: url.href };
}
