import { useMemo } from "react";
import { Icon } from "@/components/Icon";
import { Badge, Button, IconButton } from "@/components/ui";
import { useEvents } from "@/data/events";
import { DOW, MONTHS } from "@/lib/date";
import { expandEvents } from "@/lib/event-occurrences";
import { MobileListState } from "@/screens/mobile/shared/MobileScreenState";
import type { CalendarEvent } from "@/types";
import styles from "./Calendar.module.css";

const pad2 = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => `${y}-${pad2(m + 1)}-${pad2(d)}`;

/** 종일 → 시간순 → 시간 미지정 */
const sortKey = (e: CalendarEvent) => (e.allDay ? "!" : e.startTime || "~");

export interface MobileCalendarProps {
  /** 고른 날 (YYYY-MM-DD). 보이는 달도 이 날짜의 달. */
  date: string;
  onDateChange: (date: string) => void;
  onAddEvent: (date: string) => void;
  onEditEvent: (event: CalendarEvent) => void;
}

/** 모바일 캘린더 탭 — 월 그리드 + 고른 날의 일정 목록. 일정을 누르면 수정 시트. */
export const MobileCalendar = ({
  date,
  onDateChange,
  onAddEvent,
  onEditEvent,
}: MobileCalendarProps) => {
  const { data: events, status } = useEvents();
  const now = new Date();
  const todayKey = ymd(now.getFullYear(), now.getMonth(), now.getDate());

  const yr = Number(date.slice(0, 4));
  const mo = Number(date.slice(5, 7)) - 1;
  const selDay = Number(date.slice(8, 10));
  const daysInMonth = new Date(yr, mo + 1, 0).getDate();
  const monthPrefix = `${yr}-${pad2(mo + 1)}-`;

  const eventsByDay = useMemo(() => {
    const map = new Map<number, CalendarEvent[]>();
    // 반복 일정(매일·매주·매월)은 이 달의 발생일마다 한 번씩 넣는다.
    const from = `${monthPrefix}01`;
    const to = `${monthPrefix}${pad2(daysInMonth)}`;
    for (const { event, date: day8 } of expandEvents(events, from, to)) {
      const day = Number(day8.slice(8, 10));
      const list = map.get(day);
      if (list) list.push(event);
      else map.set(day, [event]);
    }
    for (const list of map.values())
      list.sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
    return map;
  }, [events, monthPrefix, daysInMonth]);

  // 달력 칸 — 앞뒤 달 날짜는 자리만 채우고 누를 수 없다.
  const cells = useMemo(() => {
    const firstDow = new Date(yr, mo, 1).getDay();
    const prevDays = new Date(yr, mo, 0).getDate();
    const arr: { day: number; muted: boolean }[] = [];
    for (let i = 0; i < firstDow; i++)
      arr.push({ day: prevDays - firstDow + 1 + i, muted: true });
    for (let i = 1; i <= daysInMonth; i++) arr.push({ day: i, muted: false });
    let nd = 1;
    while (arr.length % 7 !== 0) arr.push({ day: nd++, muted: true });
    return arr;
  }, [yr, mo, daysInMonth]);

  const selEvents = eventsByDay.get(selDay) ?? [];
  const selDow = DOW[new Date(yr, mo, selDay).getDay()];
  const selIsToday = date === todayKey;

  // 달을 옮기면 그 달 1일(이번 달이면 오늘)을 고른다.
  const moveMonth = (delta: number) => {
    const target = new Date(yr, mo + delta, 1);
    const isThisMonth =
      target.getFullYear() === now.getFullYear() && target.getMonth() === now.getMonth();
    onDateChange(
      isThisMonth ? todayKey : ymd(target.getFullYear(), target.getMonth(), 1),
    );
  };

  return (
    <div className={styles.wrap}>
      <section className={styles.cal} aria-labelledby="m-cal-month">
        <div className={styles.head}>
          <h2 id="m-cal-month" className={styles.month}>
            {yr}년 {MONTHS[mo]}
          </h2>
          <div className={styles.nav}>
            {!selIsToday && (
              <Button size="sm" variant="ghost" onClick={() => onDateChange(todayKey)}>
                오늘
              </Button>
            )}
            <IconButton aria-label="이전 달" variant="ghost" onClick={() => moveMonth(-1)}>
              <Icon name="chevronLeft" size={18} />
            </IconButton>
            <IconButton aria-label="다음 달" variant="ghost" onClick={() => moveMonth(1)}>
              <Icon name="chevronRight" size={18} />
            </IconButton>
          </div>
        </div>
        <div className={styles.grid}>
          {DOW.map((d) => (
            <span key={d} className={styles.dow} aria-hidden="true">
              {d}
            </span>
          ))}
          {cells.map((c, i) => {
            if (c.muted) {
              return (
                <span key={i} className={`${styles.day} ${styles.muted}`} aria-hidden="true">
                  {c.day}
                </span>
              );
            }
            const key = ymd(yr, mo, c.day);
            const count = eventsByDay.get(c.day)?.length ?? 0;
            const isToday = key === todayKey;
            const isSel = c.day === selDay;
            return (
              <button
                key={i}
                type="button"
                aria-pressed={isSel}
                aria-label={`${mo + 1}월 ${c.day}일${isToday ? " 오늘" : ""}${
                  count ? `, 일정 ${count}건` : ""
                }`}
                className={[
                  styles.day,
                  isToday ? styles.today : "",
                  count ? styles.hasEvent : "",
                  isSel ? styles.selected : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                onClick={() => onDateChange(key)}
              >
                {c.day}
              </button>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="m-cal-day">
        <div className={styles.dayHead}>
          <h2 id="m-cal-day" className={styles.dayTitle}>
            {mo + 1}월 {selDay}일 <small>{selDow}요일</small>
          </h2>
          {selIsToday ? (
            <Badge tone="highlight">오늘</Badge>
          ) : (
            <span className={styles.dayCount}>{selEvents.length}건</span>
          )}
        </div>

        {selEvents.length === 0 ? (
          <MobileListState
            compact
            status={status}
            loading="일정을 불러오고 있어요…"
            error="일정을 불러오지 못했어요"
            empty={{
              title: "일정이 없어요",
              description: "여유로운 하루를 보내세요.",
              action: (
                <Button size="md" onClick={() => onAddEvent(date)}>
                  <Icon name="plus" size={16} />
                  일정 추가
                </Button>
              ),
            }}
          />
        ) : (
          <ul className={styles.list}>
            {selEvents.map((e) => (
              <li key={e.id}>
                <button type="button" className={styles.event} onClick={() => onEditEvent(e)}>
                  <span className={styles.time}>
                    <b>{e.allDay || !e.startTime ? "종일" : e.startTime}</b>
                    {!e.allDay && e.startTime && e.endTime && <small>~{e.endTime}</small>}
                  </span>
                  <span
                    className={styles.card}
                    style={e.color ? { borderLeftColor: e.color } : undefined}
                  >
                    <span className={styles.title}>{e.title}</span>
                    {(e.place || e.cat || (e.repeat && e.repeat !== "none")) && (
                      <small>
                        {[e.cat, e.place, e.repeat && e.repeat !== "none" ? `${e.repeat} 반복` : ""]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
