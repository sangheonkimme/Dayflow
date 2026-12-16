import { useMemo, useState } from "react";
import { CalendarEventRow } from "@/components/CalendarEventRow";
import { Icon } from "@/components/Icon";
import {
  Button,
  Card,
  EmptyState,
  IconButton,
  PageHeader,
} from "@/components/ui";
import { DOW, toLocalYmd } from "@/lib/date";
import { EVENT_CATEGORY_COLORS } from "@/lib/categories";
import { expandEvents, type EventOccurrence } from "@/lib/event-occurrences";
import { useEvents } from "@/data/events";
import type { CalendarEvent, EventDraft } from "@/types";
import { cx } from "@/components/ui/cx";
import styles from "./CalendarPage.module.css";

export interface CalendarPageProps {
  /** 일정 추가 모달. draft 가 없으면 빠른 일정, { date } 가 있으면 그 날짜로 시작 */
  onAdd: (draft?: EventDraft) => void;
  /** 기존 일정 수정 모달 */
  onEditEvent: (event: CalendarEvent) => void;
}

interface Cell {
  d: number;
  /** 이 칸의 연·월 (인접 달 칸은 앞뒤 달) */
  date: Date;
  muted: boolean;
}

const pad2 = (n: number) => String(n).padStart(2, "0");

export function CalendarPage({ onAdd, onEditEvent }: CalendarPageProps) {
  const today = new Date();
  const todayYmd = toLocalYmd(today);
  const [cursor, setCursor] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1),
  );
  // 선택한 날 (커서 달 안의 일). 오늘이 속한 달이면 오늘, 아니면 1일.
  const [selDay, setSelDay] = useState(() => today.getDate());

  const yr = cursor.getFullYear();
  const mo = cursor.getMonth();
  const monthKey = `${yr}-${pad2(mo + 1)}`;
  const firstDay = new Date(yr, mo, 1).getDay();
  const daysInMonth = new Date(yr, mo + 1, 0).getDate();

  const cells: Cell[] = [];
  for (let i = 0; i < 42; i++) {
    const date = new Date(yr, mo, i - firstDay + 1);
    cells.push({ d: date.getDate(), date, muted: date.getMonth() !== mo });
  }

  const { data: rawEvents } = useEvents();
  // 이 달의 발생(반복 일정은 펼쳐서)을 일(day) → 목록으로 묶는다.
  const byDay = useMemo(() => {
    const map = new Map<number, EventOccurrence[]>();
    const occ = expandEvents(
      rawEvents,
      `${monthKey}-01`,
      `${monthKey}-${pad2(daysInMonth)}`,
    );
    for (const o of occ) {
      const day = Number(o.date.slice(8, 10));
      const list = map.get(day);
      if (list) list.push(o);
      else map.set(day, [o]);
    }
    return map;
  }, [rawEvents, monthKey, daysInMonth]);

  let monthTotal = 0;
  for (const list of byDay.values()) monthTotal += list.length;

  // 월 이동 — 오늘이 속한 달로 오면 오늘을, 아니면 지정한 날(없으면 1일)을 선택
  const goMonth = (m: number, day?: number) => {
    const target = new Date(yr, m, 1);
    setCursor(target);
    const isThisMonth =
      target.getFullYear() === today.getFullYear() &&
      target.getMonth() === today.getMonth();
    setSelDay(day ?? (isThisMonth ? today.getDate() : 1));
  };
  const goToday = () => {
    setCursor(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelDay(today.getDate());
  };

  const selDate = new Date(yr, mo, selDay);
  const selYmd = toLocalYmd(selDate);
  const isSelToday = selYmd === todayYmd;
  const selEvents = byDay.get(selDay) ?? [];

  return (
    <div data-screen-label="03 캘린더">
      <PageHeader
        className={styles.head}
        title="캘린더"
        sub={`${mo + 1}월 일정 ${monthTotal}개`}
        actions={
          <Button variant="primary" onClick={() => onAdd()}>
            <Icon name="plus" size={16} />
            일정 추가
          </Button>
        }
      >
        <div className={styles.monthNav}>
          <IconButton size="sm" aria-label="이전 달" onClick={() => goMonth(mo - 1)}>
            <Icon name="chevronLeft" />
          </IconButton>
          <span className={styles.monthLabel} aria-live="polite">
            {yr}년 {mo + 1}월
          </span>
          <IconButton size="sm" aria-label="다음 달" onClick={() => goMonth(mo + 1)}>
            <Icon name="chevronRight" />
          </IconButton>
          <Button size="sm" variant="ghost" onClick={goToday}>
            오늘
          </Button>
        </div>
      </PageHeader>

      <div className={styles.layout}>
        <Card className={styles.calendar}>
          <div className={styles.bigCal}>
            <div className={styles.bigCalHead} aria-hidden="true">
              {DOW.map((d, i) => (
                <div
                  key={d}
                  className={cx(styles.bigDow, i === 0 && styles.sun, i === 6 && styles.sat)}
                >
                  {d}
                </div>
              ))}
            </div>
            <div className={styles.bigCalGrid}>
              {cells.map((c, i) => {
                const ymd = toLocalYmd(c.date);
                const isToday = ymd === todayYmd;
                const dayEvents = c.muted ? [] : (byDay.get(c.d) ?? []);
                const isSelected = !c.muted && c.d === selDay;
                const dowIdx = i % 7;
                const label =
                  `${c.date.getMonth() + 1}월 ${c.d}일` +
                  (isToday ? " 오늘" : "") +
                  (dayEvents.length > 0 ? `, 일정 ${dayEvents.length}개` : "");
                return (
                  <button
                    type="button"
                    key={ymd}
                    className={cx(styles.bigCell, c.muted && styles.muted, isToday && styles.today, isSelected && styles.selected)}
                    aria-current={isToday ? "date" : undefined}
                    aria-label={label}
                    aria-pressed={isSelected}
                    onClick={() => {
                      // 인접 달 날짜를 누르면 그 달로 옮기고 그 날을 고른다
                      if (c.muted)
                        goMonth(c.date.getMonth() + (c.date.getFullYear() - yr) * 12, c.d);
                      else setSelDay(c.d);
                    }}
                  >
                    <span
                      className={cx(styles.bigCellNum, dowIdx === 0 && styles.sun, dowIdx === 6 && styles.sat)}
                    >
                      {c.d}
                      {isToday && <span className={styles.todayPill}>오늘</span>}
                    </span>
                    <span className={styles.bigCellEvents}>
                      {dayEvents.slice(0, 3).map((o) => (
                        <span
                          key={`${o.event.id}-${o.date}`}
                          className={styles.bigEvent}
                          style={{ background: o.event.color || "var(--ink)" }}
                        >
                          {!o.event.allDay && o.event.startTime && (
                            <span className={styles.bigEventTime}>{o.event.startTime}</span>
                          )}
                          {o.event.title}
                        </span>
                      ))}
                      {dayEvents.length > 3 && (
                        <span className={styles.bigEventMore}>+{dayEvents.length - 3}개</span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </Card>

        <Card as="section" aria-labelledby="cal-day-title">
          <div className={styles.dayHeader}>
            <div>
              <h2 id="cal-day-title" className={styles.dayTitle}>
                {mo + 1}월 {selDay}일
                <span className={styles.dayDow}>{DOW[selDate.getDay()]}요일</span>
              </h2>
              <div className={styles.dayCount}>
                {isSelToday ? "오늘 · " : ""}일정 {selEvents.length}개
              </div>
            </div>
            <IconButton
              size="sm"
              aria-label={`${mo + 1}월 ${selDay}일에 일정 추가`}
              title="이 날에 일정 추가"
              onClick={() => onAdd({ date: selYmd })}
            >
              <Icon name="plus" size={16} />
            </IconButton>
          </div>
          {selEvents.length === 0 ? (
            <EmptyState
              compact
              title="일정이 없어요"
              description="여유로운 하루를 보내세요."
              action={
                <Button size="sm" onClick={() => onAdd({ date: selYmd })}>
                  일정 추가
                </Button>
              }
            />
          ) : (
            <ul className={styles.dayList}>
              {selEvents.map(({ event, date }) => (
                <li key={`${event.id}-${date}`}>
                  <CalendarEventRow event={event} onEdit={onEditEvent} />
                </li>
              ))}
            </ul>
          )}
          <div className={styles.legendBlock}>
            <h3 className={styles.legendTitle}>일정 카테고리</h3>
            <div className={styles.legend}>
              {EVENT_CATEGORY_COLORS.map(([n, c]) => (
                <span key={n} className={styles.legendItem}>
                  <span className={styles.legendDot} style={{ background: c }} />
                  {n}
                </span>
              ))}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
