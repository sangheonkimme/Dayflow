import { useRef, useState } from "react";
import { useFormAction } from "@/hooks/useFormAction";
import { showToast } from "@/screens/mobile/shared/Toast";

export { SAVE_FAILED, DELETE_FAILED } from "@/hooks/useFormAction";

/** 모바일 시트는 저장 성공 시 닫기 전에 토스트를 표시한다. */
export function useSheetAction(onClose: () => void) {
  const action = useFormAction(onClose);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const deleteConfirmation = useRef(false);
  const setDeleteConfirmation = (confirming: boolean) => {
    deleteConfirmation.current = confirming;
    setConfirmingDelete(confirming);
    action.clearError();
  };
  const perform = (
    work: () => Promise<unknown>,
    done: string,
    fail: string,
    onSuccess?: () => void,
  ) =>
    action.run(work, fail, () => {
      onSuccess?.();
      showToast(done);
    });

  // 폼에서 Enter가 제출을 일으켜도 삭제 확인 중에는 저장하지 않는다.
  const run: typeof perform = (...args) =>
    deleteConfirmation.current ? Promise.resolve() : perform(...args);
  const runDelete: typeof perform = (...args) =>
    deleteConfirmation.current ? perform(...args) : Promise.resolve();

  return { ...action, run, runDelete, confirmingDelete, setDeleteConfirmation };
}
