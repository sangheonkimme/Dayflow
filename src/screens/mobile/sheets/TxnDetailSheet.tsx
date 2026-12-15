"use client";
import { useId, useState } from "react";
import { Icon } from "@/components/Icon";
import { Button } from "@/components/ui";
import { useTransactions } from "@/data/transactions";
import { formatDateWithDow } from "@/lib/date";
import { Sheet } from "@/screens/mobile/sheets/Sheet";
import { DELETE_FAILED, SAVE_FAILED, useSheetAction } from "@/screens/mobile/sheets/useSheetAction";
import { TxnForm } from "@/screens/mobile/sheets/TxnForm";
import type { Txn, TxnDraft } from "@/types";
import f from "./forms.module.css";

// 거래를 누르면 열리는 수정 시트. 저장 → useTransactions().upsert({ ...txn, ...변경 }),
// 삭제 → remove(txn.id). (PC TxnModal 수정 모드와 같은 동작)

export interface TxnDetailSheetProps {
  open: boolean;
  txn: Txn;
  onClose: () => void;
}

export function TxnDetailSheet({ open, txn, onClose }: TxnDetailSheetProps) {
  const { upsert, remove } = useTransactions();
  const { busy, error, run } = useSheetAction(onClose);
  const formId = useId();
  const [confirmDel, setConfirmDel] = useState(false);

  const save = (draft: TxnDraft) =>
    // note 와 memo 는 같은 DB 칸이라 함께 바꿔야 메모를 지울 수 있다.
    run(
      () => upsert({ ...txn, ...draft, memo: draft.note }),
      "저장했어요",
      SAVE_FAILED,
    );

  const del = () =>
    run(
      () => remove(txn.id),
      "거래를 삭제했어요",
      DELETE_FAILED,
    );

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="거래 수정"
      description={`${formatDateWithDow(new Date(`${txn.date}T00:00:00`))}${txn.time ? ` · ${txn.time}` : ""}`}
      error={error}
      footer={
        confirmDel ? (
          <>
            <p className={f.confirm}>이 거래를 삭제할까요?</p>
            <Button size="lg" onClick={() => setConfirmDel(false)} disabled={busy}>
              아니요
            </Button>
            <Button variant="danger" size="lg" onClick={() => void del()} disabled={busy}>
              삭제
            </Button>
          </>
        ) : (
          <>
            <Button variant="danger" size="lg" onClick={() => setConfirmDel(true)}>
              <Icon name="trash" size={16} />
              삭제
            </Button>
            <Button
              type="submit"
              form={formId}
              variant="primary"
              size="lg"
              className={f.grow}
              disabled={busy}
            >
              {busy ? "저장 중…" : "저장"}
            </Button>
          </>
        )
      }
    >
      <TxnForm id={formId} initial={txn} onSubmit={(d) => void save(d)} />
    </Sheet>
  );
}
