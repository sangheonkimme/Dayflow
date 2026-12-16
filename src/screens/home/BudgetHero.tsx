"use client";

import { Amount, Badge, Button, Card, EmptyState } from "@/components/ui";
import {
  categoryShare,
  currentMonthSummary,
  inferPayday,
  type CategoryShare,
} from "@/data/transactions";
import type { Subscription, Txn } from "@/types";
import styles from "./BudgetHero.module.css";

// docs/redesign-2026-12.md §5.2 — 홈 1행의 남은 예산 카드.
// 예산 = 이번 달 급여 실수령(payday 입금 합). 남은 예산 = 예산 − 이번 달 지출.
// (예전 MoneyFlow 위젯의 계산 그대로. 다만 급여 기록이 없을 때 가짜 기본값은 쓰지 않는다.)

const DAY_MS = 86_400_000;
const TOP_CATEGORIES = 5;

export type BudgetTone = "empty" | "noIncome" | "ok" | "tight" | "over";

export interface HomeBudget {
  /** 이번 달 (1–12) */
  month: number;
  /** 이번 달 거래가 하나라도 있는지 */
  hasTxns: boolean;
  /** 이번 달 급여 실수령 합 (= 예산). 0 이면 급여 기록 없음 */
  budget: number;
  /** 이번 달 모든 입금 합 */
  inflow: number;
  /** 이번 달 지출 합 (양수) */
  expense: number;
  remaining: number;
  /** 예산 사용률(%) — 100 을 넘을 수 있다 */
  usedPct: number;
  /** 급여일을 아는지 (환경설정의 월급일 또는 급여 기록으로 추정). false 면 nextPayday 는 이번 달 말일 */
  paydayKnown: boolean;
  nextPayday: Date;
  daysToPayday: number;
  /** 급여 주기(또는 이번 달) 경과율 0–100 */
  elapsedPct: number;
  /** 다음 급여일까지 하루에 쓸 수 있는 금액 (넘었으면 0) */
  perDay: number;
  /** 가장 최근 급여 입금액 (없으면 0) */
  lastPayAmount: number;
  categories: CategoryShare[];
  /** 활성 구독의 월 환산 합 */
  fixedCost: number;
  tone: BudgetTone;
}

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** year/month 의 day 일. 그 달에 없는 날(31일 등)은 말일로 맞춘다. month 는 넘쳐도 된다. */
export function dateInMonth(year: number, month: number, day: number): Date {
  const last = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(day, last));
}

export function daysBetween(from: Date, to: Date): number {
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY_MS);
}

/** 활성 구독의 월 환산 합 (연 결제는 12로 나눈다) */
export function monthlyFixedCost(subs: readonly Subscription[]): number {
  let total = 0;
  for (const s of subs) {
    if (s.status !== "active") continue;
    total += s.cycle === "년" ? Math.round(s.price / 12) : s.price;
  }
  return total;
}

/**
 * @param paydaySetting 환경설정의 월급일(일, 1–31). null 이면 가장 최근 급여 입금일로 추정한다.
 *   (lib/payday 의 preferredPayday)
 */
export function computeHomeBudget(
  txns: readonly Txn[],
  subs: readonly Subscription[],
  now: Date = new Date(),
  paydaySetting: number | null = null,
): HomeBudget {
  const today = startOfDay(now);
  const todayKey = toYmd(today);
  const summary = currentMonthSummary(txns, today);

  let budget = 0;
  let hasTxns = false;
  let lastPay: Txn | null = null;
  for (const t of txns) {
    const isPay = inferPayday(t);
    // 미래 날짜로 적어 둔 급여는 추정에서 뺀다.
    if (isPay && t.date <= todayKey && (!lastPay || t.date > lastPay.date))
      lastPay = t;
    if (!t.date.startsWith(summary.key)) continue;
    hasTxns = true;
    if (isPay) budget += t.amount;
  }

  const expense = summary.expense;
  const remaining = budget - expense;
  const usedPct = budget > 0 ? Math.round((expense / budget) * 100) : 0;

  // 다음 급여일: 환경설정의 월급일, 없으면 가장 최근 급여 입금의 "일" 로 추정.
  // 둘 다 없으면 이번 달 말일.
  const y = today.getFullYear();
  const m = today.getMonth();
  const payDay =
    paydaySetting ?? (lastPay ? Number(lastPay.date.slice(8, 10)) || 1 : null);
  let nextPayday: Date;
  let prevPayday: Date;
  if (payDay != null) {
    const thisPay = dateInMonth(y, m, payDay);
    const paidToday = lastPay != null && lastPay.date >= toYmd(thisPay);
    // 오늘이 급여일이어도 아직 입금 기록이 없으면 오늘을 급여일로 본다.
    nextPayday =
      today < thisPay || (today.getTime() === thisPay.getTime() && !paidToday)
        ? thisPay
        : dateInMonth(y, m + 1, payDay);
    prevPayday = dateInMonth(
      nextPayday.getFullYear(),
      nextPayday.getMonth() - 1,
      payDay,
    );
  } else {
    nextPayday = new Date(y, m + 1, 0);
    prevPayday = new Date(y, m, 0);
  }
  const daysToPayday = Math.max(0, daysBetween(today, nextPayday));
  const span = Math.max(1, daysBetween(prevPayday, nextPayday));
  const elapsedPct = Math.min(
    100,
    Math.max(0, Math.round((daysBetween(prevPayday, today) / span) * 100)),
  );
  const perDay = remaining > 0 ? Math.floor(remaining / Math.max(1, daysToPayday)) : 0;

  const tone: BudgetTone = !hasTxns
    ? "empty"
    : budget <= 0
      ? "noIncome"
      : usedPct >= 100
        ? "over"
        : usedPct >= 85
          ? "tight"
          : "ok";

  return {
    month: m + 1,
    hasTxns,
    budget,
    inflow: summary.income,
    expense,
    remaining,
    usedPct,
    paydayKnown: payDay != null,
    nextPayday,
    daysToPayday,
    elapsedPct,
    perDay,
    lastPayAmount: lastPay?.amount ?? 0,
    categories: categoryShare(txns, "expense", today).slice(0, TOP_CATEGORIES),
    fixedCost: monthlyFixedCost(subs),
    tone,
  };
}

/** Topbar 제목. 거래가 없거나 예산을 알 수 없으면 undefined (Topbar 기본 문구). */
export function budgetHeadline(b: HomeBudget): string | undefined {
  if (b.tone === "ok") return "이번 달은 예산 안쪽이에요";
  if (b.tone === "tight") return "예산이 얼마 안 남았어요";
  if (b.tone === "over") return "이번 달 예산을 넘었어요";
  return undefined;
}

export function toYmd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** 1,000원 단위로 내림 (하루 사용 가능 금액은 "약" 으로 보여준다) */
function roughly(n: number): number {
  return n >= 1000 ? Math.floor(n / 1000) * 1000 : n;
}

export interface BudgetHeroProps {
  budget: HomeBudget;
  /** 빠른 기록(거래 추가) 모달 열기 */
  onAdd: () => void;
  className?: string;
}

export function BudgetHero({ budget: b, onAdd, className }: BudgetHeroProps) {
  const heading = `${b.month}월 예산`;
  const ddayLabel =
    b.daysToPayday === 0
      ? b.paydayKnown
        ? "오늘 월급날"
        : "오늘 말일"
      : `${b.paydayKnown ? "월급일까지" : "월말까지"} D-${b.daysToPayday}`;

  if (b.tone === "empty") {
    return (
      <Card as="section" heading={heading} className={`${styles.hero} ${className ?? ""}`}>
        <EmptyState
          title="이번 달 기록이 아직 없어요"
          description="위의 빠른 기록에 '점심 9500'처럼 한 줄로 적어 보세요."
          action={
            <Button variant="primary" size="sm" onClick={onAdd}>
              기록하기
            </Button>
          }
        />
      </Card>
    );
  }

  const hasBudget = b.tone !== "noIncome";
  const fillPct = Math.min(100, b.usedPct);
  const maxCat = b.categories[0]?.amount ?? 0;

  return (
    <Card
      as="section"
      heading={heading}
      actions={<Badge tone="highlight">{ddayLabel}</Badge>}
      className={`${styles.hero} ${className ?? ""}`}
    >
      <div className={styles.headline}>
        <div>
          <p className={styles.label}>{hasBudget ? "남은 예산" : "이번 달 지출"}</p>
          <p className={styles.big}>
            <span className={styles.marker}>
              <Amount value={hasBudget ? b.remaining : b.expense} className={styles.mainAmount} />
            </span>
          </p>
        </div>
        {hasBudget &&
          (b.remaining > 0 ? (
            <p className={styles.aside}>
              하루 <b>약 <Amount value={roughly(b.perDay)} /></b>씩 쓸 수 있어요
            </p>
          ) : b.remaining === 0 ? (
            <p className={styles.aside}>예산을 다 썼어요</p>
          ) : (
            <p className={`${styles.aside} ${styles.asideOver}`}>
              예산을 <b><Amount value={Math.abs(b.remaining)} /></b> 넘었어요
            </p>
          ))}
      </div>

      {hasBudget ? (
        <div className={styles.meter}>
          <div className={styles.todayRow} aria-hidden="true">
            <span
              className={styles.todayLabel}
              style={{ left: `${b.elapsedPct}%`, transform: `translateX(-${b.elapsedPct}%)` }}
            >
              오늘 · {b.paydayKnown ? "급여 주기" : "이번 달"} {b.elapsedPct}%
            </span>
          </div>
          <div
            role="img"
            aria-label={`예산 ${b.budget.toLocaleString("ko-KR")}원 중 ${b.usedPct}% 사용, 기간은 ${b.elapsedPct}% 지났어요`}
            className={styles.track}
          >
            <div
              className={`${styles.fill} ${b.usedPct >= 100 ? styles.fillOver : ""}`}
              style={{ width: `${fillPct}%` }}
            />
            <div className={styles.todayLine} style={{ left: `${b.elapsedPct}%` }} />
          </div>
          <div className={styles.meterLegend}>
            <span>
              쓴 돈 <b><Amount value={b.expense} /></b> · {b.usedPct}%
            </span>
            <span>
              예산 <Amount value={b.budget} />
            </span>
          </div>
        </div>
      ) : (
        <div className={styles.notice}>
          <p>이번 달 급여 입금을 기록하면 남은 예산과 하루에 쓸 수 있는 금액을 알려드려요.</p>
          <Button variant="secondary" size="sm" onClick={onAdd}>
            급여 기록하기
          </Button>
        </div>
      )}

      <div className={styles.split}>
        <div className={styles.cats}>
          <h3 className={styles.subHeading}>어디에 썼나</h3>
          {b.categories.length === 0 ? (
            <p className={styles.muted}>이번 달 지출이 아직 없어요.</p>
          ) : (
            <ul className={styles.catList}>
              {b.categories.map((c) => (
                <li key={c.cat} className={styles.catRow}>
                  <span className={styles.catName}>{c.cat}</span>
                  <span className={styles.catTrack} aria-hidden="true">
                    <span
                      className={styles.catBar}
                      style={{ width: `${maxCat > 0 ? Math.max(2, (c.amount / maxCat) * 100) : 0}%` }}
                    />
                  </span>
                  <Amount value={c.amount} className={styles.catAmount} />
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={styles.summary}>
          <h3 className={styles.subHeading}>이번 달 요약</h3>
          <dl className={styles.summaryList}>
            <div className={styles.summaryRow}>
              <dt>
                <span className={`${styles.dot} ${styles.dotIn}`} aria-hidden="true" />
                수입
              </dt>
              <dd>
                <Amount value={b.inflow} type="in" />
              </dd>
            </div>
            <div className={styles.summaryRow}>
              <dt>
                <span className={`${styles.dot} ${styles.dotOut}`} aria-hidden="true" />
                지출
              </dt>
              <dd>
                <Amount value={b.expense} type="out" />
              </dd>
            </div>
            <div className={`${styles.summaryRow} ${styles.summarySub}`}>
              <dt>고정비 (구독 월 환산)</dt>
              <dd>
                <Amount value={b.fixedCost} />
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </Card>
  );
}
