import { useLedgerRules } from "@/data/LedgerProvider";
import { useMemo } from "react";
import { Card, formatAmount } from "@/components/ui";
import { useToday } from "@/hooks/useToday";
import { toLocalYm } from "@/lib/date";
import { monthlyReport } from "@/lib/monthly-report";
import type { Txn } from "@/types";
import styles from "./MonthlyReport.module.css";

export function MonthlyReport({ rows, month }: { rows: readonly Txn[]; month?: string }) {
  const { pro } = useLedgerRules();
  const today = useToday();
  const key = month ?? toLocalYm(today);
  const report = useMemo(() => monthlyReport(rows, key, today), [rows, key, today]);
  if (!report) return null;
  const { delta, increase, partial, projectedNet } = report;
  const comparison = key === toLocalYm(today) ? "지난달 같은 기간" : "지난달";
  return (
    <Card as="section" heading={Number(key.slice(5)) + "월 소비 리포트"} padding="sm">
      <p className={styles.summary}>
        {delta === null ? "지난달 비교 기록이 없어요." : delta === 0 ? `${comparison}과 지출이 같아요.` :
          `${comparison}보다 ${formatAmount(Math.abs(delta))} ${delta > 0 ? "더" : "덜"} 썼어요.`}
        {increase && <span> 가장 많이 늘어난 분류는 {increase.cat}입니다 (+{formatAmount(increase.amount)}).</span>}
      </p>
      <dl className={styles.metrics}>
        <div><dt>무지출</dt><dd>{report.noSpend}일</dd></div>
        <div><dt>구독 지출 비중</dt><dd>{report.subscriptionPct}%</dd></div>
        <div><dt>{partial ? "월말 예상 수지" : "월 수지"}</dt><dd>{formatAmount(projectedNet)}</dd></div>
      </dl>
      {partial && <p className={styles.note}>1~{report.elapsed}일 기록 기준 · 현재 수입에서 하루 평균 지출을 한 달치로 환산해 뺐어요.</p>}
      <details className={styles.compare}>
        <summary>분류별 지출 비교 · 절약 가능액{!pro && " (Pro)"}</summary>
        {!pro ? <p className={styles.note}>Pro에서는 분류별로 지출이 얼마나 변했는지와 절약 가능액을 확인할 수 있어요.</p> :
          !report.comparison.length ? <p className={styles.note}>비교할 지출 기록이 부족해요.</p> : <>
            <p className={styles.summary}>절약 가능액 <strong>{formatAmount(report.potential)}</strong></p>
            <p className={styles.note}>카페·쇼핑·여가·외식 중 {comparison}에도 기록이 있는 분류의 증가분을 줄인다고 가정했어요.</p>
            <table>
              <caption>{comparison}과 비교 · 지출 증가액 순</caption>
              <thead><tr><th>분류</th><th>전월</th><th>당월</th><th>증감</th></tr></thead>
              <tbody>{report.comparison.map((row) => <tr key={row.cat}>
                <th scope="row">{row.cat}</th><td>{formatAmount(row.previous)}</td>
                <td>{formatAmount(row.current)}</td>
                <td className={row.delta > 0 ? styles.rise : undefined}>{formatAmount(row.delta, { signed: true })}</td>
              </tr>)}</tbody>
            </table>
          </>}
      </details>
    </Card>
  );
}
