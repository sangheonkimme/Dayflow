import { useState } from "react";
import { showToast } from "@/screens/mobile/shared/Toast";

/** 저장 실패 문구 — 모든 시트가 같은 말을 쓴다. */
export const SAVE_FAILED = "저장하지 못했어요. 연결을 확인하고 다시 눌러 주세요.";
export const DELETE_FAILED = "삭제하지 못했어요. 잠시 후 다시 시도해 주세요.";

/**
 * 시트의 저장·삭제 공통 흐름: 한 번에 하나만 실행 → 성공하면 토스트 + 닫기,
 * 실패하면 시트를 열어 둔 채 error 문구를 남긴다(입력값 보존).
 */
export function useSheetAction(onClose: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async (work: () => Promise<unknown>, done: string, fail: string) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await work();
      showToast(done);
      onClose();
    } catch {
      setError(fail);
      setBusy(false);
    }
  };

  return { busy, error, run };
}
