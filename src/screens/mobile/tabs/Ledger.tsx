import { useMemo, useState } from "react";
import { DOW, MONTHS } from "@/lib/date";
import {
  useTransactions,
  groupByDay,
  inferIcon,
  currentMonthSummary,
  monthlyTotals,
  categoryShare,
} from "@/data/transactions";
import { TRANSACTION_CATEGORIES } from "@/lib/categories";
import { Icon } from "@/components/Icon";
import { Amount, Badge, Button, Card, Chip, EmptyState } from "@/components/ui";
import { SwipeRow } from "@/screens/mobile/shared/SwipeRow";
import { showSaveError, showToast } from "@/screens/mobile/shared/Toast";
import { paydayBadge, type MonthBudget } from "@/screens/mobile/shared/budget";
import type { Txn, TxnType } from "@/types";
import styles from "./Ledger.module.css";

// 분류 색은 데이터(카테고리 팔레트)라 인라인 동적 값으로 쓴다.
const catColor = (c: string): string =>
  (TRANSACTION_CATEGORIES as Record<string, string>)[c] ?? "var(--line-strong)";

type Scope = "all" | "out" | "in" | "sub" | "uncat";

/** 처음 보여 줄 날 수, "더 보기" 한 번에 늘어나는 날 수 */
const DAY_PAGE = 10;

const pad2 = (n: number) => String(n).padStart(2, "0");

export interface MobileLedgerProps {
  budget: MonthBudget;
  onOpenTxn: (txn: Txn) => void;
  onAddTxn: (type: TxnType) => void;
}

/** 모바일 거래 탭 — 이번 달 요약 · 월별 흐름 · 분류 분석 · 날짜별 내역. */
export const MobileLedger = ({ budget, onOpenTxn, onAddTxn }: MobileLedgerProps) => {
  const [scope, setScope] = useState<Scope>("all");
  const [dayLimit, setDayLimit] = useState(DAY_PAGE);
  const { all: ledgerTxns, remove: removeTxn } = useTransactions();
  const deleteTxn = (t: Txn) =>
    removeTxn(t.id).then(() => showToast("거래를 삭제했어요"), showSaveError);

  const hero = useMemo(() => {
    const now = new Date();
    const m = now.getMonth();
    const summary = currentMonthSummary(ledgerTxns);
    // 지난달 같은 기간(1일~오늘 날짜) 지출과 비교. 지난달 기록이 없으면 비교하지 않는다.
    const prev = new Date(now.getFullYear(), m - 1, 1);
    const prevKey = `${prev.getFullYear()}-${pad2(prev.getMonth() + 1)}`;
    const prevUntil = `${prevKey}-${pad2(now.getDate())}`;
    let prevCount = 0;
    let prevOut = 0;
    for (const t of ledgerTxns) {
      if (!t.date.startsWith(prevKey)) continue;
      prevCount++;
      if (t.type === "out" && t.date <= prevUntil) prevOut += Math.abs(t.amount);
    }
    const deltaPct =
      prevCount > 0 && prevOut > 0
        ? Math.round(((summary.expense - prevOut) / prevOut) * 100)
        : null;
    let inCount = 0;
    let outCount = 0;
    for (const t of ledgerTxns) {
      if (!t.date.startsWith(summary.key)) continue;
      if (t.type === "in") inCount++;
      else outCount++;
    }
    return {
      label: `${now.getFullYear()}년 ${MONTHS[m] ?? ""}`,
      income: summary.income,
      expense: summary.expense,
      deltaPct,
      inCount,
      outCount,
    };
  }, [ledgerTxns]);

  // 월별 추이 (만원 단위)
  const trend = useMemo(() => {
    const { in: tin, out: tout, months } = monthlyTotals(ledgerTxns);
    const max = Math.max(90, ...tin, ...tout);
    const nowKey = MONTHS[new Date().getMonth()];
    return { tin, tout, months, max, nowKey };
  }, [ledgerTxns]);

  // 분류별 지출 (이번 달)
  const cats = useMemo(
    () => categoryShare(ledgerTxns, "expense").slice(0, 6),
    [ledgerTxns],
  );
  const catTotal = cats.reduce((a, c) => a + c.amount, 0);
  const r = 42;
  const C = 2 * Math.PI * r;

  const counts = useMemo(
    () => ({
      all: ledgerTxns.length,
      out: ledgerTxns.filter((t) => t.type === "out").length,
      in: ledgerTxns.filter((t) => t.type === "in").length,
      sub: ledgerTxns.filter((t) => t.cat === "구독").length,
      uncat: ledgerTxns.filter((t) => !t.cat || t.cat === "기타").length,
    }),
    [ledgerTxns],
  );

  // 날짜별 거래 — scope 필터, 최근순. dayLimit 일까지만 그리고 "더 보기"로 늘린다.
  const { days, totalDays } = useMemo(() => {
    const scoped = ledgerTxns.filter((t) => {
      if (scope === "out") return t.type === "out";
      if (scope === "in") return t.type === "in";
      if (scope === "sub") return t.cat === "구독";
      if (scope === "uncat") return !t.cat || t.cat === "기타";
      return true;
    });
    const d = new Date();
    const todayKey = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    const out: {
      key: string;
      date: string;
      dow: string;
      total: number;
      items: Txn[];
    }[] = [];
    const grouped = [...groupByDay(scoped)];
    for (const [date, items] of grouped.slice(0, dayLimit)) {
      const dt = new Date(`${date}T00:00:00`);
      out.push({
        key: date,
        date: `${dt.getMonth() + 1}월 ${dt.getDate()}일`,
        dow: (date === todayKey ? "오늘 · " : "") + DOW[dt.getDay()],
        total: items.reduce((a, t) => a + t.amount, 0),
        items: [...items],
      });
    }
    return { days: out, totalDays: grouped.length };
  }, [ledgerTxns, scope, dayLimit]);

  const chips: [Scope, string, number][] = [
    ["all", "전체", counts.all],
    ["out", "지출", counts.out],
    ["in", "수입", counts.in],
    ["sub", "정기", counts.sub],
    ["uncat", "미분류", counts.uncat],
  ];

  const man = (v: number) => `${Math.round(v / 10000).toLocaleString()}만`;
  const hasBudget = budget.tone !== "empty" && budget.tone !== "noIncome";

  return (
    <div className={styles.wrap}>
      {/* 이번 달 요약 */}
      <Card as="section" padding="sm" aria-labelledby="m-led-h">
        <div className={styles.heroHead}>
          <h2 id="m-led-h" className={styles.heroMonth}>
            {hero.label} · {hasBudget ? "남은 예산" : "지출"}
          </h2>
          {budget.tone !== "empty" && <Badge tone="highlight">{paydayBadge(budget)}</Badge>}
        </div>
        <p className={styles.balance}>
          <Amount value={hasBudget ? budget.remaining : hero.expense} size="2xl" />
        </p>
        {hero.deltaPct !== null && (
          <p className={styles.heroSub}>
            {hero.deltaPct === 0
              ? "지난달 이맘때와 지출이 같아요"
              : `지난달 이맘때보다 지출 ${Math.abs(hero.deltaPct)}% ${
                  hero.deltaPct > 0 ? "많아요" : "적어요"
                }`}
          </p>
        )}
        {budget.tone === "noIncome" && (
          <p className={styles.heroSub}>
            월급을 기록하면 남은 예산을 보여 드려요.{" "}
            <button type="button" className={styles.inlineLink} onClick={() => onAddTxn("in")}>
              수입 기록하기
            </button>
          </p>
        )}

        <dl className={styles.stats}>
          <div>
            <dt>수입 {hero.inCount}건</dt>
            <dd>
              <Amount value={hero.income} type="in" size="md" />
            </dd>
          </div>
          <div>
            <dt>지출 {hero.outCount}건</dt>
            <dd>
              <Amount value={hero.expense} type="out" size="md" />
            </dd>
          </div>
        </dl>

        <div className={styles.trend}>
          <div className={styles.trendHead}>
            <span>월별 흐름 · {trend.months.length}개월</span>
            <span className={styles.legend}>
              <span>
                <i className={styles.swIn} />
                수입
              </span>
              <span>
                <i className={styles.swOut} />
                지출
              </span>
            </span>
          </div>
          <div className={styles.bars} aria-hidden="true">
            {trend.months.map((m, i) => (
              <div
                key={m}
                className={`${styles.col} ${m === trend.nowKey ? styles.now : ""}`}
              >
                <span
                  className={styles.bIn}
                  style={{ height: `${((trend.tin[i] ?? 0) / trend.max) * 100}%` }}
                />
                <span
                  className={styles.bOut}
                  style={{ height: `${((trend.tout[i] ?? 0) / trend.max) * 100}%` }}
                />
              </div>
            ))}
          </div>
          <div className={styles.barLabels} aria-hidden="true">
            {trend.months.map((m) => (
              <span key={m} className={m === trend.nowKey ? styles.now : ""}>
                {m.replace("월", "")}
              </span>
            ))}
          </div>
        </div>
      </Card>

      {/* 분류 분석 */}
      <Card as="section" padding="sm" heading="분류별 지출">
        <div className={styles.cats}>
          <div className={styles.donut}>
            <svg width="110" height="110" viewBox="0 0 110 110" aria-hidden="true">
              <circle
                cx={55}
                cy={55}
                r={r}
                fill="none"
                stroke="var(--sunken)"
                strokeWidth={14}
              />
              {(() => {
                let off = 0;
                return cats.map((c) => {
                  const len = catTotal > 0 ? (c.amount / catTotal) * C : 0;
                  const dashoffset = -off;
                  off += len;
                  return (
                    <circle
                      key={c.cat}
                      cx={55}
                      cy={55}
                      r={r}
                      fill="none"
                      stroke={catColor(c.cat)}
                      strokeWidth={14}
                      strokeDasharray={`${len} ${C - len}`}
                      strokeDashoffset={dashoffset}
                    />
                  );
                });
              })()}
            </svg>
            <div className={styles.donutCenter}>
              <span className={styles.donutLbl}>총 지출</span>
              <span className={styles.donutVal}>{man(hero.expense)}</span>
            </div>
          </div>
          {cats.length === 0 ? (
            <p className={styles.empty}>이번 달 지출 내역이 없어요</p>
          ) : (
            <ul className={styles.catList}>
              {cats.slice(0, 5).map((c) => (
                <li key={c.cat} className={styles.catRow}>
                  <span
                    className={styles.swatch}
                    style={{ background: catColor(c.cat) }}
                  />
                  <span className={styles.catName}>{c.cat}</span>
                  <span className={styles.catPct}>
                    {catTotal > 0 ? Math.round((c.amount / catTotal) * 100) : 0}%
                  </span>
                  <span className={styles.catAmt}>{man(c.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      {/* 내역 */}
      <section aria-labelledby="m-led-list">
        <h2 id="m-led-list" className={styles.sectionTitle}>
          내역
        </h2>
        <div className={styles.chips} role="group" aria-label="거래 필터">
          {chips.map(([key, label, count]) => (
            <Chip
              key={key}
              selected={scope === key}
              onClick={() => {
                setScope(key);
                setDayLimit(DAY_PAGE);
              }}
            >
              {label}
              <span className={styles.count}>{count}</span>
            </Chip>
          ))}
        </div>

        {days.length === 0 &&
          (ledgerTxns.length === 0 ? (
            <EmptyState
              compact
              title="아직 기록한 거래가 없어요"
              description="＋ 버튼으로 '점심 9500'처럼 한 줄로 적어 보세요."
              action={
                <Button variant="primary" size="md" onClick={() => onAddTxn("out")}>
                  기록하기
                </Button>
              }
            />
          ) : (
            <EmptyState compact title="해당 조건의 거래가 없어요" />
          ))}

        {days.map((d) => (
          <div key={d.key} className={styles.day}>
            <div className={styles.dayHead}>
              <span className={styles.dayDate}>
                {d.date}
                <small>{d.dow}</small>
              </span>
              <Amount value={d.total} signed className={styles.dayTotal} />
            </div>
            <div className={styles.dayRows}>
              {d.items.map((t) => (
                <SwipeRow
                  key={t.id}
                  actions={[
                    {
                      label: "수정",
                      color: "edit",
                      icon: "edit",
                      onClick: () => onOpenTxn(t),
                    },
                    {
                      label: "삭제",
                      color: "delete",
                      icon: "trash",
                      onClick: () => void deleteTxn(t),
                    },
                  ]}
                >
                  <button
                    type="button"
                    className={styles.row}
                    onClick={() => onOpenTxn(t)}
                  >
                    <span className={styles.ico} aria-hidden="true">
                      <Icon name={inferIcon(t)} size={16} />
                    </span>
                    <span className={styles.who}>
                      <span className={styles.whoName}>{t.label || t.cat}</span>
                      <small>
                        {[t.time, t.cat, t.pay].filter(Boolean).join(" · ")}
                      </small>
                    </span>
                    <Amount
                      value={t.amount}
                      type={t.type === "in" ? "in" : "out"}
                      className={styles.val}
                    />
                  </button>
                </SwipeRow>
              ))}
            </div>
          </div>
        ))}

        {totalDays > days.length && (
          <Button block size="md" onClick={() => setDayLimit((n) => n + DAY_PAGE)}>
            지난 기록 더 보기
          </Button>
        )}
      </section>
    </div>
  );
};
