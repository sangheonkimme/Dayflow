import { toLocalYmd } from "@/lib/date";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { Amount, Button, Card, EmptyState, Field } from "@/components/ui";
import type { Txn, TxnDraft } from "@/types";
import styles from "./TxnsPage.module.css";

interface TxnDetailProps {
  txn: Txn | null;
  onAdd?: (prefill?: TxnDraft) => void;
  onEdit?: (txn: Txn) => void;
  failedMemo?: string;
  savingMemo: boolean;
  onSaveMemo: (txn: Txn, memo: string) => Promise<boolean>;
  onDelete: (txn: Txn) => Promise<void>;
}

export function TxnDetail({
  txn,
  onAdd,
  onEdit,
  savingMemo,
  failedMemo,
  onSaveMemo,
  onDelete,
}: TxnDetailProps) {
  const [draftMemo, setMemo] = useState<string>();
  const savedMemo = txn?.memo ?? txn?.note ?? "";
  const memo = draftMemo ?? failedMemo ?? savedMemo;
  const [confirmDel, setConfirmDel] = useState(false);

  if (!txn) {
    return (
      <Card as="aside" className={styles.detail} aria-label="선택한 거래">
        <EmptyState compact title="거래를 고르면 자세히 보여요" />
      </Card>
    );
  }

  const isIn = txn.type === "in";

  return (
    <Card as="aside" className={styles.detail} aria-label="선택한 거래">
      <div className={styles.detailHead}>
        <span className={styles.detailName}>
          {txn.label}
          {txn.note ? ` · ${txn.note}` : ""}
        </span>
        <Amount
          value={txn.amount}
          type={isIn ? "in" : "out"}
          size="2xl"
          className={styles.detailAmt}
        />
      </div>

      <dl className={styles.detailRows}>
        <dt>일시</dt>
        <dd>
          {txn.date.replace(/-/g, ".")}
          {txn.time ? ` ${txn.time}` : ""}
        </dd>
        <dt>유형</dt>
        <dd>{isIn ? "수입" : "지출"}</dd>
        {txn.counterparty && (
          <>
            <dt>{isIn ? "입금자" : "받는 분"}</dt>
            <dd>{txn.counterparty}</dd>
          </>
        )}
        <dt>분류</dt>
        <dd>{txn.cat || "—"}</dd>
        <dt>결제수단</dt>
        <dd>{txn.pay || "—"}</dd>
        {!isIn && (
          <>
            <dt>고정/변동</dt>
            <dd>{txn.pay === "자동이체" ? "고정 지출" : "변동 지출"}</dd>
          </>
        )}
      </dl>

      <Field label="메모" error={failedMemo != null ? "메모가 저장되지 않았어요. 다시 저장해 주세요." : ""}>
        <textarea
          rows={3}
          value={memo}
          readOnly={savingMemo}
          placeholder="이 거래에 남길 말"
          onChange={(e) => setMemo(e.target.value)}
          onBlur={() => {
            if (!savingMemo && (memo !== savedMemo || failedMemo != null)) {
              void onSaveMemo(txn, memo).then((saved) => {
                if (saved) setMemo(undefined);
              });
            } else {
              setMemo(undefined);
            }
          }}
        />
      </Field>

      {confirmDel ? (
        <div className={styles.detailActions} role="group" aria-label="삭제 확인">
          <span className={styles.confirmText}>정말 삭제할까요?</span>
          <Button size="sm" onClick={() => setConfirmDel(false)}>
            아니요
          </Button>
          <Button
            size="sm"
            variant="danger"
            onClick={() => {
              setConfirmDel(false);
              void onDelete(txn);
            }}
          >
            삭제
          </Button>
        </div>
      ) : (
        <div className={styles.detailActions}>
          <Button
            onClick={() =>
              onAdd?.({
                ...txn,
                memo,
                note: memo,
                id: undefined,
                date: toLocalYmd(new Date()),
                label: `${txn.label} (복제)`,
              })
            }
          >
            <Icon name="copy" size={16} />
            복제
          </Button>
          <Button variant="danger" disabled={savingMemo} onClick={() => setConfirmDel(true)}>
            <Icon name="trash" size={16} />
            삭제
          </Button>
          <Button
            variant="primary"
            className={styles.pushRight}
            disabled={savingMemo}
            onClick={() => onEdit?.({ ...txn, memo, note: memo })}
          >
            <Icon name="edit" size={16} />
            수정
          </Button>
        </div>
      )}
    </Card>
  );
}
