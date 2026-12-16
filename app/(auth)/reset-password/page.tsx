import { getRecoverySession } from "@/lib/auth/recovery-session";
import { safeNextPath } from "@/lib/auth/flow";
import { ResetPasswordClient } from "./ResetPasswordClient";

export default async function ResetPasswordPage({ searchParams }: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const [recovery, { next }] = await Promise.all([getRecoverySession(), searchParams]);
  return <ResetPasswordClient
    recoveryEmail={recovery?.email ?? null}
    next={safeNextPath(typeof next === "string" ? next : undefined)}
  />;
}
