import { useFormAction } from "@/hooks/useFormAction";
import { showToast } from "@/screens/mobile/shared/Toast";

export { SAVE_FAILED, DELETE_FAILED } from "@/hooks/useFormAction";

/** 모바일 시트는 저장 성공 시 닫기 전에 토스트를 표시한다. */
export function useSheetAction(onClose: () => void) {
  const action = useFormAction(onClose);
  const run = (
    work: () => Promise<unknown>,
    done: string,
    fail: string,
    onSuccess?: () => void,
  ) =>
    action.run(work, fail, () => {
      onSuccess?.();
      showToast(done);
    });

  return { ...action, run };
}
