import { requirePlanRow } from "@/data/plan/types";
import { createCheckoutHandler } from "@/lib/payments/checkout-handler";
import { createLemonSqueezyCheckout } from "@/lib/payments/lemonsqueezy";
import { getSiteUrl } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const checkout = createCheckoutHandler({
  async loadAccount() {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (!user) return null;
    if (authError) throw authError;

    const { data, error } = await supabase
      .from("profiles")
      .select("plan")
      .eq("id", user.id)
      .maybeSingle();
    if (error) throw error;
    return { userId: user.id, email: user.email, tier: requirePlanRow(data).tier };
  },
  getRedirectUrl: () => new URL("/dashboard?upgraded=1", getSiteUrl()).href,
  createCheckout: createLemonSqueezyCheckout,
});

export async function POST(req: Request) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return Response.json({ error: "not_configured" }, { status: 501 });
  }
  return checkout(req);
}
