"use client";
import { useId } from "react";
import { useTransactions } from "@/data/transactions";
import { formatDateWithDow } from "@/lib/date";
import { Sheet } from "@/screens/mobile/sheets/Sheet";
import { SheetFormActions } from "@/screens/mobile/sheets/SheetFormActions";
import { DELETE_FAILED, SAVE_FAILED, useSheetAction } from "@/screens/mobile/sheets/useSheetAction";
import { TxnForm } from "@/screens/mobile/sheets/TxnForm";
import type { Txn, TxnDraft } from "@/types";

// 거래를 누르면 열리는 수정 시트. 저장 → useTransactions().upsert({ ...txn, ...변경 }),
// 삭제 → remove(txn.id). (PC TxnModal 수정 모드와 같은 동작)

export interface TxnDetailSheetProps {
  open: boolean;
  txn: Txn;
  onClose: () => void;
}

export function TxnDetailSheet({ open, txn, onClose }: TxnDetailSheetProps) {
  const { upsert, remove } = useTransactions();
  const action = useSheetAction(onClose);
  const { error, run, runDelete, close } = action;
  const formId = useId();

  const save = (draft: TxnDraft) =>
    run(
      () => upsert(draft),
      "저장했어요",
      SAVE_FAILED,
    );

  const del = () =>
    runDelete(
      () => remove(txn.id),
      "거래를 삭제했어요",
      DELETE_FAILED,
    );

  return (
    <Sheet
      open={open}
      onClose={close}
      title="거래 수정"
      description={`${formatDateWithDow(new Date(`${txn.date}T00:00:00`))}${txn.time ? ` · ${txn.time}` : ""}`}
      error={error}
      footer={
        <SheetFormActions
          formId={formId}
          action={action}
          submitLabel="저장"
          deleteAction={{ message: "이 거래를 삭제할까요?", onConfirm: () => void del() }}
        />
      }
    >
      <TxnForm id={formId} initial={txn} onSubmit={(d) => void save(d)} />
    </Sheet>
  );
}
