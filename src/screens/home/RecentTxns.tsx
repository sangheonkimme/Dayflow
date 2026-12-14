"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Amount, Button, Card, EmptyState, IconButton } from "@/components/ui";
import { recent, useTransactions } from "@/data/transactions";
import type { Txn } from "@/types";
import styles from "./RecentTxns.module.css";

// docs/redesign-2026-12.md §5.2 — 최근 거래 5건 (실제 <table>).

const LIMIT = 5;
const DOW = ["일", "월", "화", "수", "목", "금", "토"];

function shortDate(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dow = DOW[new Date(y, (m || 1) - 1, d || 1).getDay()];
  return `${m}.${d} ${dow}`;
}

export interface RecentTxnsProps {
  onEditTxn: (txn: Txn) => void;
  onAdd: () => void;
  className?: string;
}

export function RecentTxns({ onEditTxn, onAdd, className }: RecentTxnsProps) {
  const { all } = useTransactions();
  const rows = useMemo(() => recent(all, LIMIT), [all]);

  return (
    <Card
      as="section"
      padding="none"
      heading="최근 거래"
      actions={
        <Link href="/dashboard/txns" className={styles.link}>
          전체 거래
        </Link>
      }
      className={`${styles.card} ${className ?? ""}`}
    >
      {rows.length === 0 ? (
        <EmptyState
          compact
          title="아직 기록한 거래가 없어요"
          description="첫 거래를 남기면 최근 5건을 여기서 보여드려요."
          action={
            <Button variant="primary" size="sm" onClick={onAdd}>
              기록하기
            </Button>
          }
        />
      ) : (
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col" className={styles.colDate}>날짜</th>
                <th scope="col" className={styles.colLabel}>내역</th>
                <th scope="col" className={styles.colCat}>분류</th>
                <th scope="col" className={styles.colPay}>결제수단</th>
                <th scope="col" className={`${styles.colAmount} ${styles.num}`}>금액</th>
                <th scope="col" className={styles.colEdit}>
                  <span className={styles.srOnly}>수정</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id}>
                  <td className={styles.muted}>
                    <time dateTime={t.date}>{shortDate(t.date)}</time>
                  </td>
                  <th scope="row" className={styles.label}>
                    {t.label}
                    {t.note && <span className={styles.note}> {t.note}</span>}
                  </th>
                  <td>{t.cat || "기타"}</td>
                  <td className={styles.muted}>{t.pay || "—"}</td>
                  <td className={styles.num}>
                    <Amount value={t.amount} type={t.type} />
                  </td>
                  <td className={styles.edit}>
                    <IconButton
                      size="sm"
                      variant="ghost"
                      aria-label={`${t.label} 수정`}
                      title="수정"
                      onClick={() => onEditTxn(t)}
                    >
                      <Icon name="edit" size={16} />
                    </IconButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
