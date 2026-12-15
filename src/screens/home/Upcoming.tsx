"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Amount, Badge, Button, Card, EmptyState } from "@/components/ui";
import { useEvents } from "@/data/events";
import { expandEvents } from "@/lib/event-occurrences";
import { useSubscriptions } from "@/data/subscriptions";
import type { CalendarEvent, EventDraft, Subscription } from "@/types";
import { dateInMonth, daysBetween, startOfDay, toYmd } from "./BudgetHero";
import styles from "./Upcoming.module.css";

// docs/redesign-2026-12.md §5.2 — 다가오는 일.
// 앞으로 14일의 일정 + 구독 결제일 + 다음 급여일을 날짜순으로 최대 6줄, 날짜별로 묶는다.

const WINDOW_DAYS = 14;
const MAX_ROWS = 6;
const DOW = ["일", "월", "화", "수", "목", "금", "토"];

type UpcomingItem =
  | { kind: "event"; key: string; date: Date; event: CalendarEvent }
  | { kind: "sub"; key: string; date: Date; sub: Subscription }
  | { kind: "payday"; key: string; date: Date; amount: number };

/** 오늘 이후(오늘 포함) 첫 결제일. 알 수 없으면 null */
export function nextBillingDate(sub: Subscription, today: Date): Date | null {
  if (sub.status !== "active") return null;
  let day = sub.day;
  let month: number | undefined;
  if (sub.next) {
    const [mm, dd] = sub.next.split(".").map(Number);
    if (mm >= 1 && mm <= 12) month = mm - 1;
    if (day == null && dd >= 1 && dd <= 31) day = dd;
  }
  if (!day) return null;
  const y = today.getFullYear();
  if (sub.cycle === "년") {
    if (month == null) return null;
    const d = dateInMonth(y, month, day);
    return d < today ? dateInMonth(y + 1, month, day) : d;
  }
  const d = dateInMonth(y, today.getMonth(), day);
  return d < today ? dateInMonth(y, today.getMonth() + 1, day) : d;
}

function parseYmd(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function dayLabel(date: Date, today: Date): string {
  const base = `${date.getDate()}일 ${DOW[date.getDay()]}`;
  const diff = daysBetween(today, date);
  if (diff === 0) return `오늘 · ${base}`;
  if (diff === 1) return `내일 · ${base}`;
  if (date.getMonth() !== today.getMonth())
    return `${date.getMonth() + 1}월 ${base}`;
  return base;
}

export interface UpcomingProps {
  /** 다음 급여일. 급여 기록이 없으면 null (행을 만들지 않는다) */
  nextPayday: Date | null;
  /** 다음 급여 예상 금액 (가장 최근 급여 입금액) */
  payAmount: number;
  onEditEvent: (draft?: EventDraft) => void;
  className?: string;
}

export function Upcoming({
  nextPayday,
  payAmount,
  onEditEvent,
  className,
}: UpcomingProps) {
  const { data: events } = useEvents();
  const { all: subs } = useSubscriptions();
  const today = startOfDay(new Date());
  const todayKey = toYmd(today);
  const paydayKey = nextPayday ? toYmd(nextPayday) : "";

  const { groups, subsBeforePayday } = useMemo(() => {
    const start = parseYmd(todayKey);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + WINDOW_DAYS);
    const items: UpcomingItem[] = [];

    // 반복 일정은 이 기간 안의 발생일로 펼친다 (end 는 포함하지 않음)
    const lastDay = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 1);
    for (const o of expandEvents(events, todayKey, toYmd(lastDay))) {
      items.push({ kind: "event", key: `e-${o.event.id}-${o.date}`, date: parseYmd(o.date), event: o.event });
    }
    let beforePay = 0;
    const payday = paydayKey ? parseYmd(paydayKey) : null;
    for (const s of subs) {
      const d = nextBillingDate(s, start);
      if (!d) continue;
      if (d < end) items.push({ kind: "sub", key: `s-${s.id}`, date: d, sub: s });
      if (payday && d < payday) beforePay += s.price;
    }
    if (payday) items.push({ kind: "payday", key: "payday", date: payday, amount: payAmount });

    const rank = (it: UpcomingItem) => (it.kind === "payday" ? 0 : it.kind === "sub" ? 1 : 2);
    items.sort((a, b) => {
      const d = a.date.getTime() - b.date.getTime();
      if (d !== 0) return d;
      const r = rank(a) - rank(b);
      if (r !== 0) return r;
      if (a.kind === "event" && b.kind === "event")
        return (a.event.startTime ?? "").localeCompare(b.event.startTime ?? "");
      return 0;
    });

    const out: { key: string; label: string; items: UpcomingItem[] }[] = [];
    for (const it of items.slice(0, MAX_ROWS)) {
      const key = toYmd(it.date);
      const last = out[out.length - 1];
      if (last && last.key === key) last.items.push(it);
      else out.push({ key, label: dayLabel(it.date, start), items: [it] });
    }
    return { groups: out, subsBeforePayday: beforePay };
  }, [events, subs, todayKey, paydayKey, payAmount]);

  return (
    <Card
      as="section"
      heading="다가오는 일"
      actions={
        <Link href="/dashboard/calendar" className={styles.link}>
          캘린더
        </Link>
      }
      className={`${styles.card} ${className ?? ""}`}
    >
      {groups.length === 0 ? (
        <EmptyState
          compact
          title="앞으로 2주 동안 예정된 일이 없어요"
          description="일정을 추가하면 여기에서 먼저 보여드려요."
          action={
            <Button size="sm" onClick={() => onEditEvent({ date: todayKey })}>
              일정 추가
            </Button>
          }
        />
      ) : (
        <div className={styles.groups}>
          {groups.map((g) => (
            <div key={g.key} className={styles.group}>
              <p className={styles.dayLabel}>
                <time dateTime={g.key}>{g.label}</time>
              </p>
              <ul className={styles.list}>
                {g.items.map((it) => (
                  <li key={it.key}>
                    <UpcomingRow item={it} onEditEvent={onEditEvent} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {nextPayday && subsBeforePayday > 0 && (
        <p className={styles.footer}>
          월급일 전까지 나갈 구독 <b><Amount value={subsBeforePayday} /></b>
        </p>
      )}
    </Card>
  );
}

function UpcomingRow({
  item,
  onEditEvent,
}: {
  item: UpcomingItem;
  onEditEvent: (draft?: EventDraft) => void;
}) {
  if (item.kind === "event") {
    const e = item.event;
    const time = e.allDay ? "종일" : (e.startTime ?? "");
    return (
      <button
        type="button"
        className={`${styles.row} ${styles.rowButton}`}
        onClick={() => onEditEvent(e)}
        aria-label={`${e.title} 일정 수정`}
      >
        <Badge className={styles.badge}>일정</Badge>
        <span className={styles.title}>{e.title}</span>
        <span className={styles.meta}>{time}</span>
      </button>
    );
  }
  if (item.kind === "sub") {
    return (
      <div className={styles.row}>
        <Badge className={styles.badge}>결제</Badge>
        <span className={styles.title}>{item.sub.name}</span>
        <Amount value={item.sub.price} className={styles.amount} />
      </div>
    );
  }
  return (
    <div className={styles.row}>
      <Badge tone="income" className={styles.badge}>
        입금
      </Badge>
      <span className={styles.title}>월급 (예상)</span>
      {item.amount > 0 ? (
        <Amount value={item.amount} type="in" className={styles.amount} />
      ) : (
        <span />
      )}
    </div>
  );
}
