"use client";

import { Amount, Badge, Button, Card, EmptyState } from "@/components/ui";
import type { HomeBudget } from "@/lib/home-budget";
import styles from "./BudgetHero.module.css";

/** Topbar 제목. 거래가 없거나 예산을 알 수 없으면 undefined (Topbar 기본 문구). */
export function budgetHeadline(b: HomeBudget): string | undefined {
  if (b.tone === "ok") return "이번 달은 예산 안쪽이에요";
  if (b.tone === "tight") return "예산이 얼마 안 남았어요";
  if (b.tone === "over") return "이번 달 예산을 넘었어요";
  return undefined;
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
              오늘의 예산 <b><Amount value={b.perDay} /></b>
              {b.reserved > 0 && <><br />예정 구독료 <Amount value={b.reserved} /> 제외</>}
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
