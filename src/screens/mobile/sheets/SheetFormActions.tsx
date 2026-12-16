"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { Button } from "@/components/ui";
import styles from "./forms.module.css";

interface SheetFormActionsProps {
  formId: string;
  busy: boolean;
  submitLabel: string;
  deleteAction?: {
    message: string;
    label?: string;
    onConfirm: () => void;
  };
}

export function SheetFormActions({
  formId,
  busy,
  submitLabel,
  deleteAction,
}: SheetFormActionsProps) {
  const [confirming, setConfirming] = useState(false);
  const deleteLabel = deleteAction?.label ?? "삭제";

  if (confirming && deleteAction) {
    return (
      <>
        <p className={styles.confirm}>{deleteAction.message}</p>
        <Button size="lg" onClick={() => setConfirming(false)} disabled={busy}>
          아니요
        </Button>
        <Button variant="danger" size="lg" onClick={deleteAction.onConfirm} disabled={busy}>
          {deleteLabel}
        </Button>
      </>
    );
  }

  return (
    <>
      {deleteAction && (
        <Button variant="danger" size="lg" disabled={busy} onClick={() => setConfirming(true)}>
          <Icon name="trash" size={16} />
          {deleteLabel}
        </Button>
      )}
      <Button
        type="submit"
        form={formId}
        variant="primary"
        size="lg"
        className={styles.grow}
        disabled={busy}
      >
        {busy ? "저장 중…" : submitLabel}
      </Button>
    </>
  );
}
