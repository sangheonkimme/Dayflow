// ============================================================
// Date helpers
// ============================================================

export const DOW = ["일", "월", "화", "수", "목", "금", "토"] as const;
export const MONTHS = [
  "1월",
  "2월",
  "3월",
  "4월",
  "5월",
  "6월",
  "7월",
  "8월",
  "9월",
  "10월",
  "11월",
  "12월",
] as const;

export type DateInput = Date | string | number;

const YMD = /^\d{4}-\d{2}-\d{2}$/;

function toDate(value: DateInput): Date {
  if (value instanceof Date) return value;
  // 날짜만 저장한 값은 UTC 시각이 아니라 현지 달력 날짜다.
  return new Date(typeof value === "string" && YMD.test(value) ? `${value}T00:00:00` : value);
}

export const toLocalYm = (d: Date): string =>
  `${String(d.getFullYear()).padStart(4, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}`;

/** 로컬 기준 "YYYY-MM-DD" — toISOString 은 UTC 라 자정 전후 날짜가 밀리므로 금지 */
export const toLocalYmd = (d: Date): string =>
  `${toLocalYm(d)}-${String(d.getDate()).padStart(2, "0")}`;

/** 달력에 있는 날짜인지 확인한다. Date가 다음 달로 넘기는 값도 거른다. */
export function isValidYmd(value: string): boolean {
  if (!YMD.test(value) || value.startsWith("0000-")) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** 로컬 기준 "HH:MM" */
export const toLocalHm = (d: Date): string =>
  `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

/** "MM.DD (요일)" — used for txn day groupings */
export const formatDateWithDow = (date: DateInput): string => {
  const d = toDate(date);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${mm}.${dd} (${DOW[d.getDay()]})`;
};

/** "M월 D일 HH:MM" — sticky-note style absolute timestamp */
export const formatDateTimeShort = (date: DateInput): string => {
  const d = toDate(date);
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${m}월 ${day}일 ${hh}:${mm}`;
};

/**
 * "오늘" / "어제" / "MM.DD (요일)"
 * Returns relative label if the given date is today or yesterday relative to `today`.
 */
export const getRelativeDateLabel = (
  date: DateInput,
  today: Date = new Date(),
): string => {
  const d = toDate(date);
  const calendarDay = (x: Date) => Date.parse(`${toLocalYmd(x)}T00:00:00Z`);
  const diffDays = (calendarDay(d) - calendarDay(today)) / 86_400_000;
  if (diffDays === 0) return "오늘";
  if (diffDays === -1) return "어제";
  return formatDateWithDow(d);
};
