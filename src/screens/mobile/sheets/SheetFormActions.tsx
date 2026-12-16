"use client";

import { useEffect, useId, useRef } from "react";
import { Icon } from "@/components/Icon";
import { Button } from "@/components/ui";
import type { useSheetAction } from "./useSheetAction";
import styles from "./forms.module.css";

interface SheetFormActionsProps {
  formId: string;
  action: Pick<ReturnType<typeof useSheetAction>, "busy" | "confirmingDelete" | "setDeleteConfirmation">;
  submitLabel: string;
  deleteAction?: {
    message: string;
    label?: string;
    onConfirm: () => void;
  };
}

export function SheetFormActions({
  formId,
  action,
  submitLabel,
  deleteAction,
}: SheetFormActionsProps) {
  const { busy, confirmingDelete, setDeleteConfirmation } = action;
  const deleteLabel = deleteAction?.label ?? "삭제";
  const confirmationId = useId();
  const deleteButton = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);
  useEffect(() => {
    if (confirmingDelete) cancelButton.current?.focus();
    else if (wasConfirming.current) deleteButton.current?.focus();
    wasConfirming.current = confirmingDelete;
  }, [confirmingDelete]);

  if (confirmingDelete && deleteAction) {
    return (
      <>
        <p id={confirmationId} className={styles.confirm}>{deleteAction.message}</p>
        <Button
          ref={cancelButton}
          size="lg"
          aria-describedby={confirmationId}
          onClick={() => setDeleteConfirmation(false)}
          disabled={busy}
        >
          아니요
        </Button>
        <Button
          variant="danger"
          size="lg"
          aria-describedby={confirmationId}
          onClick={deleteAction.onConfirm}
          disabled={busy}
        >
          {deleteLabel}
        </Button>
      </>
    );
  }

  return (
    <>
      {deleteAction && (
        <Button ref={deleteButton} variant="danger" size="lg" disabled={busy} onClick={() => setDeleteConfirmation(true)}>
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
