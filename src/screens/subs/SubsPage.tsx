import { useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import {
  Amount,
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  Segmented,
} from "@/components/ui";
import { DOW } from "@/lib/date";
import { formatWon } from "@/lib/format";
import {
  billingMonth,
  formatBillingRule,
  formatStarted,
  monthlyTotal,
  subscriptionColor,
  subscriptionInitial,
  useSubscriptions,
} from "@/data/subscriptions";
import type { Subscription } from "@/types";
import { SubFormModal } from "./SubFormModal";
import styles from "./SubsPage.module.css";

// ============================================================
// 정기구독 — 매달·매년 나가는 결제 목록
// ============================================================

type SortKey = "due" | "price" | "name";
const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "due", label: "결제일순" },
  { value: "price", label: "금액순" },
  { value: "name", label: "이름순" },
];
const WEEK_DAYS = 7;
const SOON_DAYS = 3;
const MS_DAY = 86_400_000;

/** month0: 0~11 (넘치면 Date 가 다음 해로 넘긴다) */
const daysIn = (year: number, month0: number) =>
  new Date(year, month0 + 1, 0).getDate();

/**
 * 오늘부터 다음 결제일까지 남은 날(오늘이면 0). 결제일을 모르면 null.
 * 결제일이 없는 달(예: 31일 결제인데 30일까지인 달)은 말일에 결제된다고 본다.
 */
function daysUntilBilling(sub: Subscription, today: Date): number | null {
  if (!sub.day) return null;
  const y = today.getFullYear();
  const m = today.getMonth();
  const t = today.getDate();

  if (sub.cycle === "년") {
    const month = billingMonth(sub);
    if (!month) return null;
    const start = new Date(y, m, t).getTime();
    const at = (year: number) =>
      new Date(
        year,
        month - 1,
        Math.min(sub.day as number, daysIn(year, month - 1)),
      ).getTime();
    const next = at(y) >= start ? at(y) : at(y + 1);
    return Math.round((next - start) / MS_DAY);
  }

  const thisMonth = Math.min(sub.day, daysIn(y, m));
  if (thisMonth >= t) return thisMonth - t;
  return daysIn(y, m) - t + Math.min(sub.day, daysIn(y, m + 1));
}

function dueLabel(days: number): string {
  if (days === 0) return "오늘 결제";
  if (days === 1) return "내일 결제";
  return `${days}일 뒤 결제`;
}

type FormState = { mode: "add" } | { mode: "edit"; sub: Subscription } | null;

function SubsPage() {
  const { all: subs, status, isLoading } = useSubscriptions();
  const [sortBy, setSortBy] = useState<SortKey>("due");
  const [form, setForm] = useState<FormState>(null);

  // 날짜가 바뀌어도 한 화면 안에서는 같은 "오늘"을 쓴다.
  const today = useMemo(() => new Date(), []);

  const rows = useMemo(
    () => subs.map((sub) => ({ sub, due: daysUntilBilling(sub, today) })),
    [subs, today],
  );
  const active = rows.filter((r) => r.sub.status === "active");
  const pausedCount = rows.length - active.length;

  const perMonth = monthlyTotal(subs);
  const perYear = active.reduce(
    (sum, r) => sum + (r.sub.cycle === "월" ? r.sub.price * 12 : r.sub.price),
    0,
  );
  const nextUp = active
    .filter((r) => r.due !== null)
    .sort((a, b) => (a.due as number) - (b.due as number))[0];

  const sorted = useMemo(() => {
    const far = Number.MAX_SAFE_INTEGER;
    const compare = {
      due: (a: (typeof rows)[number], b: (typeof rows)[number]) =>
        (a.due ?? far) - (b.due ?? far),
      price: (a: (typeof rows)[number], b: (typeof rows)[number]) =>
        b.sub.price - a.sub.price,
      name: (a: (typeof rows)[number], b: (typeof rows)[number]) =>
        a.sub.name.localeCompare(b.sub.name, "ko"),
    }[sortBy];
    const on = rows.filter((r) => r.sub.status === "active").sort(compare);
    const off = rows.filter((r) => r.sub.status !== "active").sort(compare);
    return [...on, ...off];
  }, [rows, sortBy]);

  // 오늘부터 7일 — 날짜별 결제 예정 구독
  const week = useMemo(
    () =>
      Array.from({ length: WEEK_DAYS }, (_, i) => {
        const date = new Date(
          today.getFullYear(),
          today.getMonth(),
          today.getDate() + i,
        );
        const items = rows
          .filter((r) => r.sub.status === "active" && r.due === i)
          .map((r) => r.sub);
        return { date, items };
      }),
    [rows, today],
  );
  const weekTotal = week.reduce(
    (sum, d) => sum + d.items.reduce((s, x) => s + x.price, 0),
    0,
  );

  const openAdd = () => setForm({ mode: "add" });
  const empty = subs.length === 0;

  return (
    <div className={styles.page} data-screen-label="06 정기구독">
      <PageHeader
        title="정기구독"
        sub={
          empty ? (
            "매달·매년 나가는 결제를 한곳에 모아 봐요"
          ) : (
            <>
              사용 중 <b>{active.length}건</b>
              {nextUp && (
                <>
                  {" "}
                  · 다음 결제 <b>{nextUp.sub.name}</b>{" "}
                  {nextUp.due === 0 ? "오늘" : `D-${nextUp.due}`}
                </>
              )}
            </>
          )
        }
        actions={
          <Button variant="primary" onClick={openAdd}>
            <Icon name="plus" size={16} /> 구독 추가
          </Button>
        }
      />

      {status === "error" ? (
        <Card>
          <EmptyState
            title="구독을 불러오지 못했어요"
            description="잠시 후 새로고침해 주세요."
          />
        </Card>
      ) : empty ? (
        <Card>
          {isLoading ? (
            <p className={styles.loading}>불러오는 중이에요…</p>
          ) : (
            <EmptyState
              title="아직 등록한 구독이 없어요"
              description="넷플릭스나 통신비처럼 정기적으로 나가는 결제를 적어 두면, 홈에서 다가오는 결제일을 미리 볼 수 있어요."
              action={
                <Button variant="primary" onClick={openAdd}>
                  첫 구독 추가하기
                </Button>
              }
            />
          )}
        </Card>
      ) : (
        <>
          <Card className={styles.hero}>
            <div className={styles.heroMain}>
              <div className={styles.label}>매달 나가는 돈</div>
              <Amount value={perMonth} size="2xl" className={styles.heroValue} />
              <div className={styles.heroSub}>
                1년이면 <b>{formatWon(perYear)}</b>
                {pausedCount > 0 && <> · 일시정지 {pausedCount}건</>}
              </div>
            </div>
            <div className={styles.heroWeek}>
              <div className={styles.label}>
                앞으로 7일
                {weekTotal > 0 && (
                  <span className={styles.weekTotal}>
                    <Amount value={weekTotal} size="sm" /> 결제 예정
                  </span>
                )}
              </div>
              <ol className={styles.week}>
                {week.map(({ date, items }, i) => (
                  <li
                    key={date.getTime()}
                    className={
                      styles.weekCell + (i === 0 ? ` ${styles.weekToday}` : "")
                    }
                  >
                    <span className={styles.weekDow}>
                      {i === 0 ? "오늘" : DOW[date.getDay()]}
                    </span>
                    <span className={styles.weekNum}>{date.getDate()}</span>
                    <span className={styles.weekPills}>
                      {items.slice(0, 3).map((s) => (
                        <span
                          key={s.id}
                          className={styles.pill}
                          style={{ background: subscriptionColor(s) }}
                          title={s.name}
                        >
                          {subscriptionInitial(s)}
                        </span>
                      ))}
                      {items.length > 3 && (
                        <span className={styles.more}>+{items.length - 3}</span>
                      )}
                    </span>
                    {items.length > 0 && (
                      <span className={styles.srOnly}>
                        {items.map((s) => s.name).join(", ")} 결제
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          </Card>

          <Card
            heading={`구독 목록 ${subs.length}건`}
            actions={
              <Segmented
                aria-label="정렬"
                size="sm"
                options={SORT_OPTIONS}
                value={sortBy}
                onChange={setSortBy}
              />
            }
          >
            <ul className={styles.list}>
              {sorted.map(({ sub, due }) => {
                const paused = sub.status !== "active";
                const soon = !paused && due !== null && due <= SOON_DAYS;
                return (
                  <li key={sub.id}>
                    <button
                      type="button"
                      className={
                        styles.row + (paused ? ` ${styles.rowPaused}` : "")
                      }
                      onClick={() => setForm({ mode: "edit", sub })}
                      aria-label={`${sub.name} 수정`}
                    >
                      <span
                        className={styles.mark}
                        style={{ background: subscriptionColor(sub) }}
                        aria-hidden="true"
                      >
                        {subscriptionInitial(sub)}
                      </span>
                      <span className={styles.rowText}>
                        <span className={styles.rowName}>
                          {sub.name}
                          {paused && <Badge>일시정지</Badge>}
                          {soon && (
                            <Badge tone="highlight">
                              {dueLabel(due as number)}
                            </Badge>
                          )}
                        </span>
                        <span className={styles.rowMeta}>
                          {sub.cat} · {formatBillingRule(sub)}
                          {sub.started && <> · {formatStarted(sub)}부터</>}
                        </span>
                      </span>
                      <span className={styles.rowPrice}>
                        <Amount value={sub.price} size="md" />
                        <span className={styles.rowCycle}>
                          {sub.cycle === "월" ? "매월" : "매년"}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>
        </>
      )}

      {form && (
        <SubFormModal
          sub={form.mode === "edit" ? form.sub : null}
          onClose={() => setForm(null)}
        />
      )}
    </div>
  );
}

export { SubsPage };
