import type { CalendarEvent } from "@/types";
import { toLocalYmd } from "@/lib/date";

// 반복 일정(매일 · 매주 · 매월)을 날짜 범위 안의 실제 발생일로 펼친다.
// 일정은 시작일(date) 한 줄만 저장되므로, 화면은 이 함수로 보이는 기간만 펼쳐 그린다.
// 매월 반복은 시작일의 "일" 이 없는 달(예: 31일)은 건너뛴다.

export interface EventOccurrence {
  event: CalendarEvent;
  /** 이 발생일 "YYYY-MM-DD" (반복이 아니면 event.date 와 같다) */
  date: string;
}

function parseYmd(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function repeatsOn(event: CalendarEvent, start: Date, day: Date): boolean {
  switch (event.repeat) {
    case "매일":
      return true;
    case "매주":
      return day.getDay() === start.getDay();
    case "매월":
      return day.getDate() === start.getDate();
    default:
      return day.getTime() === start.getTime();
  }
}

/** from ~ to (둘 다 포함, "YYYY-MM-DD") 사이의 발생을 날짜 → 시작 시각 순으로 돌려준다. */
export function expandEvents(
  events: readonly CalendarEvent[],
  from: string,
  to: string,
): EventOccurrence[] {
  const out: EventOccurrence[] = [];
  for (const event of events) {
    if (!event.repeat || event.repeat === "none") {
      if (event.date >= from && event.date <= to)
        out.push({ event, date: event.date });
      continue;
    }
    if (event.date > to) continue;
    const start = parseYmd(event.date);
    const day = parseYmd(event.date > from ? event.date : from);
    const last = parseYmd(to);
    for (; day <= last; day.setDate(day.getDate() + 1)) {
      if (repeatsOn(event, start, day)) out.push({ event, date: toLocalYmd(day) });
    }
  }
  return out.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      occurrenceSortKey(a).localeCompare(occurrenceSortKey(b)),
  );
}

/** 같은 날 안의 정렬 키 — 종일 → 시각순 → 시각 없음 ("!" < 숫자 < "~") */
export function occurrenceSortKey(o: EventOccurrence): string {
  return o.event.allDay ? "!" : o.event.startTime || "~";
}
