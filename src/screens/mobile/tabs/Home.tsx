import { useMemo, useState } from "react";
import { useTransactions, recent as selectRecent } from "@/data/transactions";
import { useEvents, upcoming as selectUpcoming } from "@/data/events";
import { useSubscriptions } from "@/data/subscriptions";
import { useChecklist } from "@/data/checklist";
import { useStickyNotes } from "@/data/sticky-notes";
import { Icon } from "@/components/Icon";
import { Amount, Badge, Card, IconButton, formatAmount } from "@/components/ui";
import { SwipeRow } from "@/screens/mobile/shared/SwipeRow";
import { toReceiptDetail } from "@/screens/mobile/shared/TxnDetailBridge";
import type { MonthBudget } from "@/screens/mobile/shared/budget";
import type { Subscription, Txn } from "@/types";
import styles from "./Home.module.css";

const DAY_MS = 86_400_000;
const UPCOMING_DAYS = 14;
const UPCOMING_MAX = 4;

const pad2 = (n: number) => String(n).padStart(2, "0");
const toKey = (d: Date) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const startOfToday = () => {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
};

/** "오늘" / "어제" / "내일" / "12.11" */
function relDayLabel(dateKey: string, today: Date): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return dateKey;
  const diff = Math.round(
    (new Date(y, m - 1, d).getTime() - today.getTime()) / DAY_MS,
  );
  if (diff === 0) return "오늘";
  if (diff === -1) return "어제";
  if (diff === 1) return "내일";
  return `${m}.${d}`;
}

/** 구독의 다음 결제일 (오늘 포함). 계산할 수 없으면 null. */
function nextBilling(s: Subscription, today: Date): Date | null {
  const y = today.getFullYear();
  const m = today.getMonth();
  const clamp = (yy: number, mm: number, dd: number) =>
    new Date(yy, mm, Math.min(dd, new Date(yy, mm + 1, 0).getDate()));
  if (s.cycle === "월" && s.day) {
    const cur = clamp(y, m, s.day);
    return cur >= today ? cur : clamp(y, m + 1, s.day);
  }
  const mmdd = s.next?.match(/^(\d{1,2})\.(\d{1,2})$/);
  if (!mmdd) return null;
  const nm = Number(mmdd[1]) - 1;
  const nd = Number(mmdd[2]);
  const cur = clamp(y, nm, nd);
  return cur >= today ? cur : clamp(y + 1, nm, nd);
}

interface UpcomingItem {
  key: string;
  date: string;
  sortTime: string;
  title: string;
  meta: string;
  amount?: number;
  target: "calendar" | "subs";
}

export interface MobileHomeProps {
  budget: MonthBudget;
  onNavigate: (route: "ledger" | "calendar" | "memo" | "subs") => void;
  onOpenTxn: (detail: unknown) => void;
}

export const MobileHome = ({ budget, onNavigate, onOpenTxn }: MobileHomeProps) => {
  const today = startOfToday();

  // ── 다가오는 일: 14일 안의 일정 + 구독 결제 ──
  const { data: events } = useEvents();
  const { all: subs } = useSubscriptions();
  const upcomingItems = useMemo<UpcomingItem[]>(() => {
    const t0 = startOfToday();
    const endKey = toKey(new Date(t0.getTime() + (UPCOMING_DAYS - 1) * DAY_MS));
    const evs: UpcomingItem[] = selectUpcoming(events, 50, t0)
      .filter((e) => e.date <= endKey)
      .map((e) => ({
        key: `e-${e.id}`,
        date: e.date,
        sortTime: e.allDay ? "" : (e.startTime ?? ""),
        title: e.title,
        meta: e.allDay || !e.startTime ? "종일" : e.startTime,
        target: "calendar",
      }));
    const bills: UpcomingItem[] = subs
      .filter((s) => s.status === "active")
      .flatMap((s) => {
        const d = nextBilling(s, t0);
        if (!d) return [];
        const k = toKey(d);
        if (k > endKey) return [];
        return [
          {
            key: `s-${s.id}`,
            date: k,
            sortTime: "",
            title: s.name,
            meta: "구독 결제",
            amount: s.price,
            target: "subs" as const,
          },
        ];
      });
    return [...evs, ...bills]
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) || a.sortTime.localeCompare(b.sortTime),
      )
      .slice(0, UPCOMING_MAX);
  }, [events, subs]);

  // ── 최근 거래 ──
  const { all: txnsAll, remove: removeTxn } = useTransactions();
  const recentTxns = useMemo(() => selectRecent(txnsAll, 3), [txnsAll]);
  const txnMeta = (t: Txn) =>
    [relDayLabel(t.date, today), t.cat, t.pay].filter(Boolean).join(" · ");

  // ── 스티커 ──
  const { data: stickies } = useStickyNotes();
  const firstSticky = stickies[0];

  // ── 오늘 할 일 ──
  const { data: todos, upsert: upsertTodo, remove: removeTodo } = useChecklist();
  const [newTodo, setNewTodo] = useState("");
  const doneCount = todos.filter((t) => t.done).length;
  const addTodo = () => {
    const v = newTodo.trim();
    if (!v) return;
    upsertTodo({ id: Date.now(), text: v, done: false, time: "지금" });
    setNewTodo("");
  };

  const barPct = Math.min(100, Math.max(0, budget.usedPct));
  const over = budget.usedPct >= 100;

  return (
    <div className={styles.stack}>
      {/* 남은 예산 */}
      <Card as="section" padding="sm" aria-labelledby="m-budget-h">
        <div className={styles.budgetHead}>
          <h2 id="m-budget-h" className={styles.budgetLabel}>
            남은 예산
          </h2>
          <Badge tone="highlight">
            {budget.daysToPayday === 0
              ? "오늘 월급날"
              : `월급일까지 D-${budget.daysToPayday}`}
          </Badge>
        </div>
        <p className={styles.budgetValue}>
          <span className={styles.marker}>
            <Amount value={budget.remaining} size="2xl" />
          </span>
        </p>
        <div
          className={styles.meter}
          role="img"
          aria-label={`예산의 ${budget.usedPct}% 사용, 급여 주기는 ${budget.elapsedPct}% 지났어요`}
        >
          <div
            className={`${styles.meterFill} ${over ? styles.meterOver : ""}`}
            style={{ width: `${barPct}%` }}
          />
          <div
            className={styles.meterToday}
            style={{ left: `${budget.elapsedPct}%` }}
          />
        </div>
        <div className={styles.budgetFoot}>
          <span>
            쓴 돈 {formatAmount(budget.expense)} · {budget.usedPct}%
          </span>
          <span>하루 약 {formatAmount(budget.perDay)}</span>
        </div>
      </Card>

      {/* 다가오는 일 */}
      <Card
        as="section"
        padding="sm"
        heading="다가오는 일"
        actions={
          <button
            type="button"
            className={styles.more}
            onClick={() => onNavigate("calendar")}
          >
            캘린더
          </button>
        }
      >
        {upcomingItems.length === 0 ? (
          <p className={styles.empty}>앞으로 2주 동안 예정된 일이 없어요</p>
        ) : (
          <ul className={styles.list}>
            {upcomingItems.map((it) => (
              <li key={it.key}>
                <button
                  type="button"
                  className={styles.row}
                  onClick={() => onNavigate(it.target)}
                >
                  <span className={styles.when}>
                    {relDayLabel(it.date, today)}
                  </span>
                  <span className={styles.rowMain}>
                    <span className={styles.rowTitle}>{it.title}</span>
                    <span className={styles.rowMeta}>{it.meta}</span>
                  </span>
                  {it.amount != null && (
                    <Amount value={it.amount} className={styles.rowAmount} />
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* 최근 거래 */}
      <Card
        as="section"
        padding="sm"
        heading="최근 거래"
        actions={
          <button
            type="button"
            className={styles.more}
            onClick={() => onNavigate("ledger")}
          >
            전체
          </button>
        }
      >
        {recentTxns.length === 0 ? (
          <p className={styles.empty}>아직 기록한 거래가 없어요</p>
        ) : (
          <div className={styles.list}>
            {recentTxns.map((t) => (
              <SwipeRow
                key={t.id}
                actions={[
                  {
                    label: "수정",
                    color: "edit",
                    icon: "edit",
                    onClick: () => onOpenTxn(toReceiptDetail(t)),
                  },
                  {
                    label: "삭제",
                    color: "delete",
                    icon: "trash",
                    onClick: () => removeTxn(t.id),
                  },
                ]}
              >
                <button
                  type="button"
                  className={styles.row}
                  onClick={() => onOpenTxn(toReceiptDetail(t))}
                >
                  <span className={styles.rowMain}>
                    <span className={styles.rowTitle}>{t.label}</span>
                    <span className={styles.rowMeta}>{txnMeta(t)}</span>
                  </span>
                  <Amount
                    value={t.amount}
                    type={t.type === "in" ? "in" : "out"}
                    className={styles.rowAmount}
                  />
                </button>
              </SwipeRow>
            ))}
          </div>
        )}
      </Card>

      {/* 스티커 한 줄 → 메모 탭 */}
      {firstSticky && (
        <button
          type="button"
          className={`${styles.sticky} ${styles[firstSticky.color] ?? ""}`}
          onClick={() => onNavigate("memo")}
          aria-label={`스티커 메모 ${stickies.length}장 · 메모 탭에서 전체 보기`}
        >
          <span className={styles.stickyText}>
            {firstSticky.text.split("\n")[0] || firstSticky.title}
          </span>
          <span className={styles.stickyMore}>
            전체 {stickies.length}
            <Icon name="chevronRight" size={14} />
          </span>
        </button>
      )}

      {/* 오늘 할 일 */}
      <Card
        as="section"
        padding="sm"
        heading="오늘 할 일"
        actions={
          <span>
            {doneCount} / {todos.length}
          </span>
        }
      >
        <div className={styles.list}>
          {todos.map((t) => (
            <SwipeRow key={t.id} onDelete={() => removeTodo(t.id)}>
              <button
                type="button"
                className={styles.todo}
                aria-pressed={t.done}
                onClick={() => upsertTodo({ ...t, done: !t.done })}
              >
                <span
                  className={`${styles.check} ${t.done ? styles.checkOn : ""}`}
                  aria-hidden="true"
                >
                  {t.done && <Icon name="check" size={14} />}
                </span>
                <span
                  className={`${styles.todoText} ${t.done ? styles.todoDone : ""}`}
                >
                  {t.text}
                </span>
                {t.time && <span className={styles.todoTag}>{t.time}</span>}
              </button>
            </SwipeRow>
          ))}
          <form
            className={styles.todoAdd}
            onSubmit={(e) => {
              e.preventDefault();
              addTodo();
            }}
          >
            <label htmlFor="m-todo-new" className={styles.srOnly}>
              새 할 일
            </label>
            <input
              id="m-todo-new"
              className={styles.todoInput}
              value={newTodo}
              onChange={(e) => setNewTodo(e.target.value)}
              placeholder="할 일 추가하기"
              enterKeyHint="done"
            />
            <IconButton aria-label="할 일 추가" type="submit" variant="ghost">
              <Icon name="plus" />
            </IconButton>
          </form>
        </div>
      </Card>
    </div>
  );
};
