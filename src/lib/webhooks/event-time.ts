import { isValidYmd } from "@/lib/date";

// 발생 순서 비교에 서버의 시간대나 수신 시각이 끼어들지 않게 한다.
export function parseEventTime(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const iso = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(iso)
    || !isValidYmd(iso.slice(0, 10))) return null;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
