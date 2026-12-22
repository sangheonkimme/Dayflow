import { useMemo } from "react";
import { Card, formatAmount } from "@/components/ui";
import { useToday } from "@/hooks/useToday";
import { toLocalYm } from "@/lib/date";
import { monthlyReport } from "@/lib/monthly-report";
import type { Txn } from "@/types";
import styles from "./MonthlyReport.module.css";

export function MonthlyReport({ rows, month }: { rows: readonly Txn[]; month?: string }) {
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
    </Card>
  );
}
