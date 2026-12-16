import { createHmac, timingSafeEqual } from "node:crypto";
import { AUTH_CALLBACK_PATH, RESET_PASSWORD_PATH, safeNextPath } from "./flow";

export const RECOVERY_COOKIE = "dayflow-password-recovery";
export const RECOVERY_REQUEST_COOKIE = "dayflow-password-recovery-request";
export const RECOVERY_TTL_SECONDS = 10 * 60;

type RecoverySession = { sub: string; session_id: string };

function sessionIdentity(value: unknown): RecoverySession | null {
  if (!value || typeof value !== "object") return null;
  if (!("sub" in value) || typeof value.sub !== "string" || !value.sub) return null;
  if (!("session_id" in value) || typeof value.session_id !== "string" || !value.session_id) return null;
  return { sub: value.sub, session_id: value.session_id };
}

export function recoverySecret(): string | undefined {
  return process.env.DAYFLOW_PASSWORD_RECOVERY_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
}

export function recoveryCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: RESET_PASSWORD_PATH,
    maxAge: RECOVERY_TTL_SECONDS,
  };
}

export function recoveryRequestCookieOptions(secure: boolean) {
  return { ...recoveryCookieOptions(secure), path: AUTH_CALLBACK_PATH, maxAge: 60 * 60 };
}

export function recoveryVerifierCookieName(url: string): string {
  const projectRef = new URL(url).hostname.split(".")[0];
  return `sb-${projectRef}-auth-token-code-verifier`;
}

function signature(payload: string, secret: string) {
  return createHmac("sha256", secret).update("dayflow-password-recovery:").update(payload).digest();
}

function signatureMatches(expected: Buffer, encoded: string): boolean {
  const supplied = Buffer.from(encoded, "base64url");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export function createRecoveryRequestTicket(
  verifier: string,
  secret: string,
  now = Date.now(),
  next?: string,
): string {
  const expiresAt = now + recoveryRequestCookieOptions(true).maxAge * 1000;
  const encodedNext = next && Buffer.from(safeNextPath(next)).toString("base64url");
  const payload = encodedNext && encodedNext.length <= 1800 ? `${expiresAt}.${encodedNext}` : String(expiresAt);
  return payload + "." + signature(`request:${payload}:${verifier}`, secret).toString("base64url");
}

export function matchesRecoveryRequestTicket(
  ticket: string | undefined,
  verifier: string | undefined,
  secret: string | undefined,
  now = Date.now(),
): boolean {
  return readRecoveryRequestTicket(ticket, verifier, secret, now) !== null;
}

export function readRecoveryRequestTicket(
  ticket: string | undefined,
  verifier: string | undefined,
  secret: string | undefined,
  now = Date.now(),
): { next?: string } | null {
  if (!ticket || !verifier || !secret || ticket.length > 2048) return null;
  const parts = /^(\d+)(?:\.([A-Za-z0-9_-]+))?\.([A-Za-z0-9_-]+)$/.exec(ticket);
  if (!parts || Number(parts[1]) <= now) return null;
  const payload = parts[2] ? `${parts[1]}.${parts[2]}` : parts[1];
  if (!signatureMatches(signature(`request:${payload}:${verifier}`, secret), parts[3])) return null;
  return parts[2] ? { next: safeNextPath(Buffer.from(parts[2], "base64url").toString("utf8")) } : {};
}

/** The access token must come directly from a successful Supabase recovery exchange. */
export function createRecoveryTicket(accessToken: string, secret: string, now = Date.now()): string | null {
  try {
    const claims: unknown = JSON.parse(Buffer.from(accessToken.split(".")[1], "base64url").toString("utf8"));
    const session = sessionIdentity(claims);
    if (!session) return null;
    const payload = Buffer.from(JSON.stringify({
      ...session,
      expiresAt: now + RECOVERY_TTL_SECONDS * 1000,
    })).toString("base64url");
    return payload + "." + signature(payload, secret).toString("base64url");
  } catch {
    return null;
  }
}

export function readRecoveryTicket(
  ticket: string | undefined,
  secret: string | undefined,
  now = Date.now(),
): RecoverySession | null {
  if (!ticket || !secret || ticket.length > 2048) return null;
  const parts = /^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(ticket);
  if (!parts) return null;

  const [, payload, encodedSignature] = parts;
  if (!signatureMatches(signature(payload, secret), encodedSignature)) return null;

  try {
    const value = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!Number.isFinite(value?.expiresAt) || value.expiresAt <= now) return null;
    return sessionIdentity(value);
  } catch {
    return null;
  }
}

export function matchesRecoverySession(ticket: RecoverySession, verifiedClaims: unknown): boolean {
  const current = sessionIdentity(verifiedClaims);
  return current?.sub === ticket.sub && current.session_id === ticket.session_id;
}
