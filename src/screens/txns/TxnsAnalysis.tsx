import { memo } from "react";
import { Amount, Card, EmptyState, formatAmount } from "@/components/ui";
import { monthLabel, type TransactionIndex } from "./summary";
import styles from "./TxnsPage.module.css";

const MAN = 10_000;

export const TxnsAnalysis = memo(function TxnsAnalysis({
  index,
  month,
}: {
  index: TransactionIndex;
  month: string;
}) {
  const trend = index.trend(month);
  const cats = index.spending(month);
  const maxV = Math.max(1, ...trend.flatMap((b) => [b.income, b.expense]));
  const maxCat = Math.max(1, cats.rows[0]?.amount ?? 0);
  const first = trend[0];
  const rangeLabel = `${monthLabel(first.key)} – ${monthLabel(month)}`;

  return (
    <div className={styles.analysis}>
      <Card
        as="section"
        heading="월별 추이"
        className={styles.trendCard}
        actions={
          <div className={styles.legend} aria-hidden="true">
            <span className={styles.legendItem}>
              <span className={`${styles.swatch} ${styles.swatchIn}`} />
              수입
            </span>
            <span className={styles.legendItem}>
              <span className={`${styles.swatch} ${styles.swatchOut}`} />
              지출
            </span>
          </div>
        }
      >
        <p className={styles.cardSub}>{rangeLabel} · 단위 만원</p>
        <ul className={styles.chart}>
          {trend.map((b) => {
            const isCur = b.key === month;
            const inMan = Math.round(b.income / MAN);
            const outMan = Math.round(b.expense / MAN);
            return (
              <li
                key={b.key}
                className={`${styles.chartCol} ${isCur ? styles.chartCur : ""}`}
              >
                <span className={styles.srOnly}>
                  {monthLabel(b.key)} 수입 {formatAmount(b.income)}, 지출{" "}
                  {formatAmount(b.expense)}
                </span>
                <div className={styles.chartBars} aria-hidden="true">
                  <div className={styles.barSlot}>
                    {inMan > 0 && (
                      <span className={styles.barValue}>
                        {inMan.toLocaleString("ko-KR")}
                      </span>
                    )}
                    <span
                      className={`${styles.bar} ${styles.barIn}`}
                      style={{ height: `${(b.income / maxV) * 100}%` }}
                    />
                  </div>
                  <div className={styles.barSlot}>
                    {outMan > 0 && (
                      <span className={styles.barValue}>
                        {outMan.toLocaleString("ko-KR")}
                      </span>
                    )}
                    <span
                      className={`${styles.bar} ${styles.barOut}`}
                      style={{ height: `${(b.expense / maxV) * 100}%` }}
                    />
                  </div>
                </div>
                <span className={styles.chartAxis} aria-hidden="true">
                  {b.m}월
                </span>
              </li>
            );
          })}
        </ul>
        <details className={styles.trendDetails}>
          <summary>월별 금액 표로 보기</summary>
          <div className={styles.tableWrap}>
            <table aria-label="월별 수입과 지출">
              <thead>
                <tr><th scope="col">기간</th><th scope="col">수입</th><th scope="col">지출</th></tr>
              </thead>
              <tbody>
                {trend.map((row) => (
                  <tr key={row.key}>
                    <th scope="row">{monthLabel(row.key)}</th>
                    <td>{formatAmount(row.income)}</td>
                    <td>{formatAmount(row.expense)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </Card>

      <Card as="section" heading="분류별 지출">
        <p className={styles.cardSub}>
          {monthLabel(month)} · 총 {formatAmount(cats.total)}
        </p>
        {cats.rows.length === 0 ? (
          <EmptyState compact title="이 달에는 지출이 없어요" />
        ) : (
          <ul className={styles.catList}>
            {cats.rows.map((c) => (
              <li key={c.name} className={styles.catRow}>
                <span className={styles.catName}>{c.name}</span>
                <span className={styles.catPct}>{c.pct.toFixed(1)}%</span>
                <Amount value={c.amount} className={styles.catAmt} />
                <span className={styles.catTrack} aria-hidden="true">
                  <span
                    className={styles.catFill}
                    style={{ width: `${(c.amount / maxCat) * 100}%` }}
                  />
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
});
