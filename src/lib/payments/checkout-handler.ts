import "server-only";
import type { PlanTier } from "@/data/plan/types";
import type { createLemonSqueezyCheckout } from "./lemonsqueezy";
import type { CheckoutBilling } from "./types";

type CheckoutAccount = { userId: string; email?: string; tier: PlanTier };
type CheckoutResult = Awaited<ReturnType<typeof createLemonSqueezyCheckout>>;
type PendingCheckout = {
  billing: CheckoutBilling;
  redirectUrl: string;
  result: Promise<CheckoutResult>;
};

export function createCheckoutHandler({
  loadAccount,
  getRedirectUrl,
  createCheckout,
}: {
  loadAccount: () => Promise<CheckoutAccount | null>;
  getRedirectUrl: () => string;
  createCheckout: typeof createLemonSqueezyCheckout;
}) {
  const pending = new Map<string, PendingCheckout>();

  return async function checkout(req: Request): Promise<Response> {
    const origin = req.headers.get("origin");
    if (origin !== null && origin !== new URL(req.url).origin) {
      return Response.json({ error: "invalid_origin" }, { status: 403 });
    }

    const contentType = req.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
    if (contentType !== "application/json") {
      return Response.json({ error: "invalid_content_type" }, { status: 415 });
    }
    const body: unknown = await req.json().catch(() => null);
    const billing = body && typeof body === "object" && "billing" in body ? body.billing : null;
    if (billing !== "month" && billing !== "year") {
      return Response.json({ error: "invalid_billing" }, { status: 400 });
    }

    let account: CheckoutAccount | null;
    try {
      account = await loadAccount();
    } catch {
      return Response.json({ error: "plan_unavailable" }, { status: 503 });
    }
    if (!account) return Response.json({ error: "unauthorized" }, { status: 401 });
    if (account.tier === "pro") return Response.json({ error: "already_pro" }, { status: 409 });

    const { userId, email } = account;
    let redirectUrl: string;
    try {
      redirectUrl = getRedirectUrl();
    } catch {
      return Response.json({ error: "not_configured" }, { status: 501 });
    }

    const ongoing = pending.get(userId);
    if (ongoing && (ongoing.billing !== billing || ongoing.redirectUrl !== redirectUrl)) {
      return Response.json({ error: "checkout_in_progress" }, { status: 409 });
    }

    let checkoutResult = ongoing?.result;
    if (!checkoutResult) {
      checkoutResult = Promise.resolve()
        .then(() => createCheckout({ userId, email, billing, redirectUrl }))
        .catch((): CheckoutResult => ({ ok: false, reason: "api_error" }))
        .finally(() => pending.delete(userId));
      pending.set(userId, { billing, redirectUrl, result: checkoutResult });
    }

    const result = await checkoutResult;
    if (!result.ok) {
      return Response.json(
        { error: result.reason },
        { status: result.reason === "not_configured" ? 501 : 502 },
      );
    }
    return Response.json({ url: result.url });
  };
}
