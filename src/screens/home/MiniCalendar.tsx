"use client";

import { useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { CalendarEventRow } from "@/components/CalendarEventRow";
import { Button, Card, IconButton } from "@/components/ui";
import { DOW, toLocalYmd } from "@/lib/date";
import { expandEvents } from "@/lib/event-occurrences";
import type { EventDraft } from "@/types";
import { useEvents } from "@/data/events";
import styles from "./MiniCalendar.module.css";

export interface MiniCalendarProps {
  /** 캘린더 화면으로 이동 */
  onOpen: () => void;
  /** 일정 수정(기존 일정) 또는 추가(`{ date }` 만 담은 초안) 모달 열기 */
  onEditEvent?: (draft?: EventDraft) => void;
  /** 바깥 Card 에 합쳐지는 className (그리드 배치용) */
  className?: string;
}

const pad2 = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM-DD" → "12/17 (수)" */
function shortDate(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return `${m}/${d} (${DOW[new Date(y, m - 1, d).getDay()]})`;
}

/** 홈 "책상" 줄의 미니 달력 — 날짜를 누르면 그날 일정, 아니면 임박 일정 2개. */
export function MiniCalendar({ onOpen, onEditEvent, className }: MiniCalendarProps) {
  const today = new Date();
  const yr = today.getFullYear(),
    mo = today.getMonth();
  const firstDay = new Date(yr, mo, 1).getDay();
  const daysInMonth = new Date(yr, mo + 1, 0).getDate();
  const daysPrev = new Date(yr, mo, 0).getDate();
  // 선택된 날짜 (현재 달 기준 day, null = 임박 일정 노출)
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  const cells: { d: number; muted?: boolean }[] = [];
  for (let i = firstDay - 1; i >= 0; i--) cells.push({ d: daysPrev - i, muted: true });
  for (let i = 1; i <= daysInMonth; i++) cells.push({ d: i });
  while (cells.length < 42)
    cells.push({ d: cells.length - daysInMonth - firstDay + 1, muted: true });

  const { data: events } = useEvents();
  const monthKey = `${yr}-${pad2(mo + 1)}`;
  const todayKey = toLocalYmd(today);
  // 반복 일정은 펼쳐서 센다 (lib/event-occurrences)
  const monthOcc = useMemo(
    () => expandEvents(events, `${monthKey}-01`, `${monthKey}-${pad2(daysInMonth)}`),
    [events, monthKey, daysInMonth],
  );
  const eventDays = useMemo(
    () => new Set(monthOcc.map((o) => Number(o.date.slice(8, 10)))),
    [monthOcc],
  );
  // 임박 일정 2개 — 오늘부터 60일 안에서 찾는다
  const upcoming = useMemo(() => {
    const [y, m, d] = todayKey.split("-").map(Number);
    const until = toLocalYmd(new Date(y, m - 1, d + 60));
    return expandEvents(events, todayKey, until).slice(0, 2);
  }, [events, todayKey]);
  const selectedEvents = useMemo(() => {
    if (selectedDay == null) return [];
    const dateStr = `${monthKey}-${pad2(selectedDay)}`;
    return monthOcc.filter((o) => o.date === dateStr);
  }, [monthOcc, selectedDay, monthKey]);
  const visibleEvents = selectedDay == null ? upcoming : selectedEvents;
  const monthEventCount = monthOcc.length;

  return (
    <Card
      as="section"
      padding="sm"
      className={className ? `${styles.calCard} ${className}` : styles.calCard}
      heading={`${yr}년 ${mo + 1}월`}
      actions={
        <>
          <span className={styles.count}>일정 {monthEventCount}개</span>
          <IconButton size="sm" variant="ghost" aria-label="캘린더 열기" onClick={onOpen}>
            <Icon name="arrowRight" size={18} />
          </IconButton>
        </>
      }
    >
      <div className={styles.calGrid}>
        {DOW.map((d) => (
          <div key={d} className={styles.dow} aria-hidden="true">
            {d}
          </div>
        ))}
        {cells.map((c, i) => {
          if (c.muted) {
            return (
              <div key={i} className={`${styles.calDay} ${styles.muted}`} aria-hidden="true">
                {c.d}
              </div>
            );
          }
          const isToday = c.d === today.getDate();
          const has = eventDays.has(c.d);
          const isSelected = selectedDay === c.d;
          const cls = [
            styles.calDay,
            isToday && styles.today,
            has && styles.has,
            isSelected && styles.selected,
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <button
              key={i}
              type="button"
              className={cls}
              aria-pressed={isSelected}
              aria-label={`${mo + 1}월 ${c.d}일${isToday ? ", 오늘" : ""}${has ? ", 일정 있음" : ""}`}
              onClick={() => setSelectedDay(isSelected ? null : c.d)}
            >
              {c.d}
            </button>
          );
        })}
      </div>

      <div className={styles.events}>
        {selectedDay != null && (
          <div className={styles.selHead}>
            <span>
              {mo + 1}월 {selectedDay}일 일정 {selectedEvents.length}개
            </span>
            <div className={styles.selActions}>
              {onEditEvent && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onEditEvent({ date: `${monthKey}-${pad2(selectedDay)}` })}
                >
                  <Icon name="plus" size={16} />
                  일정 추가
                </Button>
              )}
              <IconButton
                size="sm"
                variant="ghost"
                aria-label="날짜 선택 해제"
                onClick={() => setSelectedDay(null)}
              >
                <Icon name="x" size={16} />
              </IconButton>
            </div>
          </div>
        )}
        {visibleEvents.length === 0 && (
          <p className={styles.empty}>
            {selectedDay != null ? "등록된 일정이 없어요" : "다가오는 일정이 없어요"}
          </p>
        )}
        {visibleEvents.map(({ event: ev, date }, i) => (
          <CalendarEventRow
            key={`${ev.id}-${date}`}
            event={ev}
            onEdit={onEditEvent}
            compact
            upcoming={selectedDay == null && i === 0}
            dateLabel={selectedDay == null && date !== todayKey ? shortDate(date) : undefined}
          />
        ))}
      </div>
    </Card>
  );
}
