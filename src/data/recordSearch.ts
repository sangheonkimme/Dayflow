import { formatAmount } from "@/lib/format";
import type { CalendarEvent, MemoDoc, Txn } from "@/types";
import { memoPlainText } from "./memos";

type SearchValue = string | number | null | undefined;

export function matches(query: string, ...fields: SearchValue[]) {
  return fields.some((value) => value != null && String(value).toLowerCase().includes(query));
}

export function transactionSummary(txn: Txn) {
  const money = formatAmount(txn.amount, { type: txn.type });
  return [money, txn.cat, txn.counterparty].filter(Boolean).join(" · ");
}

export function eventSummary(event: CalendarEvent) {
  if (event.allDay) return `${event.date} · 종일`;
  return event.startTime ? `${event.date} ${event.startTime}` : event.date;
}

export function matchesTransaction(query: string, txn: Txn) {
  return matches(query, txn.label, txn.cat, txn.note, txn.memo, txn.pay, txn.counterparty, txn.date, Math.abs(txn.amount)) ||
    (/[₩,+−]/.test(query) && matches(query, transactionSummary(txn)));
}

export function matchesEvent(query: string, event: CalendarEvent) {
  return matches(query, event.title, event.place, event.memo, event.cat, event.date, event.startTime,
    event.allDay ? "종일" : undefined) ||
    (query.includes(" ") && matches(query, eventSummary(event)));
}

export function matchesMemo(query: string, memo: MemoDoc) {
  return matches(query, memo.title, ...memo.tags) || matches(query, memoPlainText(memo.body), memo.excerpt);
}

/** 결과가 많은 분류만 추가로 펼친다. 검색어가 바뀌면 호출부에서 크기를 초기화한다. */
export function searchGroup<T, R>(items: readonly T[], limit: number, toHit: (row: T) => R) {
  return { total: items.length, hits: items.slice(0, limit).map(toHit) };
}
