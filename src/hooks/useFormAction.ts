import { useEffect, useRef, useState } from "react";

export const SAVE_FAILED = "저장하지 못했어요. 연결을 확인하고 다시 눌러 주세요.";
export const DELETE_FAILED = "삭제하지 못했어요. 잠시 후 다시 시도해 주세요.";

export function useFormAction(onClose: () => void) {
  const pending = useRef(false);
  const mounted = useRef(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const run = async (work: () => Promise<unknown>, failure: string, onSuccess?: () => void) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch {
      pending.current = false;
      if (mounted.current) {
        setError(failure);
        setBusy(false);
      }
      return;
    }
    if (!mounted.current) return;
    onSuccess?.();
    onClose();
  };

  const close = () => {
    if (!pending.current) onClose();
  };

  return { busy, error, run, close, clearError: () => setError("") };
}
