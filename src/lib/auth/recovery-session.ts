import "server-only";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import {
  matchesRecoverySession,
  readRecoveryTicket,
  recoverySecret,
  RECOVERY_COOKIE,
} from "./recovery";

export async function getRecoverySession() {
  const cookieStore = await cookies();
  const ticket = readRecoveryTicket(cookieStore.get(RECOVERY_COOKIE)?.value, recoverySecret());
  if (!ticket) return null;

  try {
    const { auth } = await createClient();
    const { data, error } = await auth.getClaims();
    if (error || !matchesRecoverySession(ticket, data?.claims)) return null;
    const email = data?.claims.email;
    return { auth, cookieStore, email: typeof email === "string" ? email : "" };
  } catch {
    return null;
  }
}
