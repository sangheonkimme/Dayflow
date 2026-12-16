"use client";
import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { matches, matchesEvent, matchesMemo, matchesTransaction, searchGroup } from "@/data/recordSearch";
import { Amount, Button, EmptyState, Field } from "@/components/ui";
import { useChecklist } from "@/data/checklist";
import { useEvents } from "@/data/events";
import { memoPlainText, useMemos } from "@/data/memos";
import { useStickyNotes } from "@/data/sticky-notes";
import { formatBillingRule, useSubscriptions } from "@/data/subscriptions";
import { inferIcon, useTransactions } from "@/data/transactions";
import { Sheet } from "@/screens/mobile/sheets/Sheet";
import type {
  CalendarEvent,
  ChecklistTask,
  MemoDoc,
  StickyNote,
  Subscription,
  Txn,
} from "@/types";
import f from "./forms.module.css";
import styles from "./SearchSheet.module.css";

// 통합 검색 — 내 거래·일정·구독·메모·스티커·할 일을 실제 데이터에서 찾는다.
// 결과를 누르면 그 항목의 편집 시트/화면으로 바로 간다(MobileApp 의 onPick).

export type SearchRoute = "ledger" | "calendar" | "memo" | "subs";

export type SearchPick =
  | { kind: "txn"; txn: Txn }
  | { kind: "event"; event: CalendarEvent }
  | { kind: "sub"; sub: Subscription }
  | { kind: "memo"; memo: MemoDoc }
  | { kind: "sticky"; note: StickyNote }
  | { kind: "todo"; task: ChecklistTask }
  | { kind: "route"; route: SearchRoute };

export interface SearchSheetProps {
  open: boolean;
  onClose: () => void;
  onPick: (pick: SearchPick) => void;
}

const PER_GROUP = 5;
const FOCUS_DELAY_MS = 280;

const SHORTCUTS: ReadonlyArray<{ route: SearchRoute; icon: string; label: string }> = [
  { route: "ledger", icon: "receipt", label: "거래 내역" },
  { route: "calendar", icon: "cal", label: "캘린더" },
  { route: "memo", icon: "note", label: "메모" },
  { route: "subs", icon: "repeat", label: "구독 관리" },
];

interface Hit {
  key: string;
  icon: string;
  title: string;
  sub: string;
  amount?: ReactNode;
  pick: SearchPick;
}

interface Group {
  label: string;
  total: number;
  hits: Hit[];
}

const md = (ymd: string) => `${Number(ymd.slice(5, 7))}.${Number(ymd.slice(8, 10))}`;

export function SearchSheet({ open, onClose, onPick }: SearchSheetProps) {
  const [q, setQ] = useState("");
  const [limits, setLimits] = useState<Record<string, number>>({});
  const query = useDeferredValue(q.trim().toLowerCase());
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const t = window.setTimeout(
      () => inputRef.current?.focus({ preventScroll: true }),
      FOCUS_DELAY_MS,
    );
    return () => window.clearTimeout(t);
  }, [open]);

  const { all: txns } = useTransactions();
  const { data: events } = useEvents();
  const { all: subs } = useSubscriptions();
  const { all: memos } = useMemos();
  const { data: stickies } = useStickyNotes();
  const { data: todos } = useChecklist();

  const groups = useMemo<Group[]>(() => {
    if (!query) return [];
    const group = <T,>(label: string, items: T[], toHit: (it: T) => Hit): Group => ({
      label,
      ...searchGroup(items, limits[label] ?? PER_GROUP, toHit),
    });

    const txnHits = txns
      .filter((t) => matchesTransaction(query, t))
      .sort((a, b) => b.date.localeCompare(a.date) || (b.time ?? "").localeCompare(a.time ?? ""));
    const eventHits = events
      .filter((e) => matchesEvent(query, e))
      .sort((a, b) => b.date.localeCompare(a.date));
    const subHits = subs.filter((s) => matches(query, s.name, s.cat, s.price));
    const memoHits = memos.filter((m) => matchesMemo(query, m));
    const stickyHits = stickies.filter((n) => matches(query, n.title, n.text));
    const todoHits = todos.filter((t) => matches(query, t.text));

    return [
      group("거래", txnHits, (t) => ({
        key: `t-${t.id}`,
        icon: inferIcon(t),
        title: t.label || t.cat || "거래",
        sub: [md(t.date), t.cat].filter(Boolean).join(" · "),
        amount: <Amount value={t.amount} type={t.type === "in" ? "in" : "out"} />,
        pick: { kind: "txn", txn: t },
      })),
      group("일정", eventHits, (e) => ({
        key: `e-${e.id}`,
        icon: "cal",
        title: e.title,
        sub: [md(e.date), e.allDay ? "종일" : e.startTime, e.place].filter(Boolean).join(" · "),
        pick: { kind: "event", event: e },
      })),
      group("구독", subHits, (s) => ({
        key: `s-${s.id}`,
        icon: "repeat",
        title: s.name,
        sub: [formatBillingRule(s), s.status === "paused" ? "일시정지" : s.cat].join(" · "),
        amount: <Amount value={s.price} />,
        pick: { kind: "sub", sub: s },
      })),
      group("메모", memoHits, (m) => ({
        key: `m-${m.id}`,
        icon: "note",
        title: m.title || "제목 없음",
        sub: memoPlainText(m.body).slice(0, 60),
        pick: { kind: "memo", memo: m },
      })),
      group("스티커", stickyHits, (n) => ({
        key: `n-${n.id}`,
        icon: "pin",
        title: n.title || n.text.split("\n")[0] || "스티커",
        sub: n.title ? n.text.split("\n")[0] : "",
        pick: { kind: "sticky", note: n },
      })),
      group("할 일", todoHits, (t) => ({
        key: `c-${t.id}`,
        icon: "check",
        title: t.text,
        sub: t.done ? "끝냄" : "오늘 할 일",
        pick: { kind: "todo", task: t },
      })),
    ].filter((g) => g.total > 0);
  }, [query, txns, events, subs, memos, stickies, todos, limits]);

  const total = groups.reduce((a, g) => a + g.total, 0);

  return (
    <Sheet open={open} onClose={onClose} title="검색" size="full">
      <form
        role="search"
        className={`${f.form} ${styles.bar}`}
        onSubmit={(e) => {
          e.preventDefault();
          inputRef.current?.blur();
        }}
      >
        <Field
          label="거래 · 일정 · 구독 · 메모 검색"
          hideLabel
          leading={<Icon name="search" size={18} />}
        >
          <input
            ref={inputRef}
            type="search"
            value={q}
            autoComplete="off"
            enterKeyHint="search"
            placeholder="가게 이름, 일정, 메모 내용…"
            onChange={(e) => { setQ(e.target.value); setLimits({}); }}
          />
        </Field>
      </form>

      {!query && (
        <section aria-labelledby="m-search-short">
          <h3 id="m-search-short" className={styles.groupTitle}>
            바로 가기
          </h3>
          <div className={styles.shortcuts}>
            {SHORTCUTS.map((s) => (
              <button
                key={s.route}
                type="button"
                className={styles.shortcut}
                onClick={() => onPick({ kind: "route", route: s.route })}
              >
                <span className={styles.ico} aria-hidden="true">
                  <Icon name={s.icon} size={18} />
                </span>
                {s.label}
              </button>
            ))}
          </div>
        </section>
      )}

      {query && total === 0 && (
        <EmptyState title={`"${q.trim()}" 결과가 없어요`} description="다른 낱말로 찾아보세요." />
      )}

      {query && total > 0 && (
        <>
          <p className={styles.count} aria-live="polite">
            {total.toLocaleString("ko-KR")}개 찾았어요
          </p>
          {groups.map((g) => (
            <section key={g.label} aria-label={g.label} className={styles.group}>
              <h3 className={styles.groupTitle}>
                {g.label}
                {g.total > g.hits.length && (
                  <span className={styles.more}>
                    {g.total}개 중 {g.hits.length}개
                  </span>
                )}
              </h3>
              <ul className={styles.list}>
                {g.hits.map((h) => (
                  <li key={h.key}>
                    <button type="button" className={styles.hit} onClick={() => onPick(h.pick)}>
                      <span className={styles.ico} aria-hidden="true">
                        <Icon name={h.icon} size={18} />
                      </span>
                      <span className={styles.hitText}>
                        <span className={styles.hitTitle}>
                          <Highlight text={h.title} query={query} />
                        </span>
                        {h.sub && (
                          <span className={styles.hitSub}>
                            <Highlight text={h.sub} query={query} />
                          </span>
                        )}
                      </span>
                      {h.amount && <span className={styles.hitAmount}>{h.amount}</span>}
                    </button>
                  </li>
                ))}
              </ul>
              {g.total > g.hits.length && (
                <Button onClick={() => setLimits((prev) => ({ ...prev, [g.label]: g.hits.length + PER_GROUP }))}>
                  {g.label} 더 보기
                </Button>
              )}
            </section>
          ))}
        </>
      )}
    </Sheet>
  );
}

function Highlight({ text, query }: { text: string; query: string }) {
  const i = text.toLowerCase().indexOf(query);
  if (!query || i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className={styles.mark}>{text.slice(i, i + query.length)}</mark>
      {text.slice(i + query.length)}
    </>
  );
}
