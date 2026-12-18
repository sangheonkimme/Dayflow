import { useMemo, useRef, useState } from "react";
import { DOW, MONTHS, toLocalYmd } from "@/lib/date";
import {
  useTransactions,
  inferIcon,
  currentMonthSummary,
  monthlyTotals,
  categoryShare,
} from "@/data/transactions";
import { TRANSACTION_CATEGORIES } from "@/lib/categories";
import { Icon } from "@/components/Icon";
import { Amount, Badge, Button, Card, Chip } from "@/components/ui";
import { MobileListState } from "@/screens/mobile/shared/MobileScreenState";
import { SwipeRow } from "@/screens/mobile/shared/SwipeRow";
import { showToast } from "@/screens/mobile/shared/Toast";
import { paydayBadge, type MonthBudget } from "@/screens/mobile/shared/budget";
import { monthLabel } from "@/screens/txns/summary";
import { TransactionImport } from "@/screens/txns/TransactionImport";
import type { Txn, TxnType } from "@/types";
import {
  groupLedgerHistory,
  ledgerFilterCounts,
  ledgerHistoryPage,
  type LedgerScope,
} from "./ledgerHistory";
import styles from "./Ledger.module.css";

// 분류 색은 데이터(카테고리 팔레트)라 인라인 동적 값으로 쓴다.
const catColor = (c: string): string =>
  (TRANSACTION_CATEGORIES as Record<string, string>)[c] ?? "var(--line-strong)";

const pad2 = (n: number) => String(n).padStart(2, "0");

export interface MobileLedgerProps {
  budget: MonthBudget;
  onOpenTxn: (txn: Txn) => void;
  onAddTxn: (type: TxnType) => void;
}

/** 모바일 거래 탭 — 이번 달 요약 · 월별 흐름 · 분류 분석 · 날짜별 내역. */
export const MobileLedger = ({ budget, onOpenTxn, onAddTxn }: MobileLedgerProps) => {
  const [scope, setScope] = useState<LedgerScope>("all");
  const [page, setPage] = useState(1);
  const [historyMonth, setHistoryMonth] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const importButton = useRef<HTMLButtonElement>(null);
  const { all: ledgerTxns, status, remove: removeTxn } = useTransactions();
  const deleteTxn = (t: Txn) =>
    removeTxn(t.id).then(() => showToast("거래를 삭제했어요"));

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

  const historyTxns = useMemo(
    () => historyMonth ? ledgerTxns.filter((txn) => txn.date.slice(0, 7) === historyMonth) : ledgerTxns,
    [historyMonth, ledgerTxns],
  );
  const counts = useMemo(() => ledgerFilterCounts(historyTxns), [historyTxns]);
  const history = useMemo(() => groupLedgerHistory(historyTxns, scope), [historyTxns, scope]);
  const todayKey = toLocalYmd(new Date());
  const { days, hasMore } = useMemo(() => {
    const visible = ledgerHistoryPage(history, page);
    const days = visible.days.map((day) => {
      const date = new Date(`${day.date}T00:00:00`);
      return {
        ...day,
        label: `${date.getMonth() + 1}월 ${date.getDate()}일`,
        weekday: (day.date === todayKey ? "오늘 · " : "") + DOW[date.getDay()],
      };
    });
    return { days, hasMore: visible.hasMore };
  }, [history, page, todayKey]);

  const chips: [LedgerScope, string, number][] = [
    ["all", "전체", counts.all],
    ["out", "지출", counts.out],
    ["in", "수입", counts.in],
    ["sub", "정기", counts.sub],
    ["uncat", "미분류", counts.uncat],
  ];

  const man = (v: number) => `${Math.round(v / 10000).toLocaleString()}만`;
  const hasBudget = budget.tone !== "empty" && budget.tone !== "noIncome";
  const showImportedMonth = (importedMonth: string) => {
    setHistoryMonth(importedMonth);
    setScope("all");
    setPage(1);
  };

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
        <div className={styles.historyControls}>
          <h2 id="m-led-list" className={styles.sectionTitle}>내역</h2>
          <Button ref={importButton} onClick={() => setImportOpen(true)} aria-haspopup="dialog">
            <Icon name="upload" size={16} />
            거래 가져오기
          </Button>
        </div>
        {historyMonth && (
          <div className={styles.historyControls}>
            <span>{monthLabel(historyMonth)} 내역</span>
            <Button variant="ghost" onClick={() => {
              setHistoryMonth(null);
              setPage(1);
              importButton.current?.focus();
            }}>
              모든 달 보기
            </Button>
          </div>
        )}
        <div className={styles.chips} role="group" aria-label="거래 필터">
          {chips.map(([key, label, count]) => (
            <Chip
              key={key}
              selected={scope === key}
              onClick={() => {
                setScope(key);
                setPage(1);
              }}
            >
              {label}
              <span className={styles.count}>{count}</span>
            </Chip>
          ))}
        </div>

        {days.length === 0 && (
          <MobileListState
            compact
            status={status}
            loading="거래를 불러오고 있어요…"
            error="거래를 불러오지 못했어요"
            empty={ledgerTxns.length === 0 ? {
              title: "아직 기록한 거래가 없어요",
              description: "＋ 버튼으로 '점심 9500'처럼 한 줄로 적어 보세요.",
              action: (
                <Button variant="primary" size="md" onClick={() => onAddTxn("out")}>
                  기록하기
                </Button>
              ),
            } : { title: "해당 조건의 거래가 없어요" }}
          />
        )}

        {days.map((d) => (
          <div key={d.date} className={styles.day}>
            <div className={styles.dayHead}>
              <span className={styles.dayDate}>
                {d.label}
                <small>{d.weekday}</small>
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
                      onClick: () => deleteTxn(t),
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
                      {t.counterparty && (
                        <small className={styles.counterparty}>
                          {t.type === "in" ? "입금자" : "받는 분"} {t.counterparty}
                        </small>
                      )}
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

        {hasMore && (
          <Button block size="md" onClick={() => setPage((current) => current + 1)}>
            지난 기록 더 보기
          </Button>
        )}
      </section>
      {importOpen && (
        <TransactionImport onClose={() => setImportOpen(false)} onImported={showImportedMonth} />
      )}
    </div>
  );
};
