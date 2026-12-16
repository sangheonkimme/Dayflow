import { useEffect, useId, useRef } from "react";
import { useFormAction } from "@/hooks/useFormAction";
import { Icon } from "@/components/Icon";
import { Button, IconButton } from "@/components/ui";
import accessibility from "@/components/ui/visuallyHidden.module.css";
import styles from "./ModalForm.module.css";

export { SAVE_FAILED, DELETE_FAILED, useFormAction as useModalAction } from "@/hooks/useFormAction";

export type ModalAction = ReturnType<typeof useFormAction>;

export function ModalCloseButton({ action }: { action: ModalAction }) {
  return (
    <IconButton variant="ghost" className="modal-close" onClick={action.close} disabled={action.busy} aria-label="닫기">
      <Icon name="x" size={16} />
    </IconButton>
  );
}

export function ModalActionError({ message }: { message: string }) {
  return message ? <p className={styles.error} role="alert">{message}</p> : null;
}

export function ModalEditActions({
  action,
  formId,
  isExisting,
  confirmDelete,
  setConfirmDelete,
  onDelete,
  onBack,
}: {
  action: ModalAction;
  formId: string;
  isExisting: boolean;
  confirmDelete: boolean;
  setConfirmDelete: (confirm: boolean) => void;
  onDelete?: () => void;
  onBack?: () => void;
}) {
  const { busy, clearError } = action;
  const pendingLabel = confirmDelete ? "삭제 중…" : "저장 중…";
  const confirmationId = useId();
  const deleteButton = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);

  useEffect(() => {
    if (confirmDelete) cancelButton.current?.focus();
    else if (wasConfirming.current) deleteButton.current?.focus();
    wasConfirming.current = confirmDelete;
  }, [confirmDelete]);

  const changeConfirmation = (confirm: boolean) => {
    clearError();
    setConfirmDelete(confirm);
  };

  return (
    <>
      <ModalActionError message={action.error} />
      <span className={accessibility.visuallyHidden} role="status">{busy ? pendingLabel : ""}</span>
      <div
        className="modal-foot edit"
        role={confirmDelete ? "group" : undefined}
        aria-labelledby={confirmDelete ? confirmationId : undefined}
        aria-busy={busy || undefined}
      >
        {confirmDelete ? (
          <>
            <span id={confirmationId} className="del-confirm-label">정말 삭제할까요?</span>
            <Button ref={cancelButton} onClick={() => changeConfirmation(false)} disabled={busy}>아니요</Button>
            <Button variant="danger" onClick={onDelete} disabled={busy}>
              {busy ? pendingLabel : "네, 삭제"}
            </Button>
          </>
        ) : (
          <>
            {onDelete && (
              <Button
                ref={deleteButton}
                variant="ghost"
                className={styles.del}
                onClick={() => changeConfirmation(true)}
                disabled={busy}
              >
                <Icon name="trash" size={14} /> 삭제
              </Button>
            )}
            {onBack && (
              <Button variant="ghost" onClick={onBack} disabled={busy}>
                한 줄로 적기
              </Button>
            )}
            <div className={styles.spacer} />
            <Button onClick={action.close} disabled={busy}>취소</Button>
            <Button variant="primary" type="submit" form={formId} disabled={busy}>
              {busy ? pendingLabel : isExisting ? "저장하기" : "추가하기"}
            </Button>
          </>
        )}
      </div>
    </>
  );
}
