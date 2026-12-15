"use client";
import { useEffect, useSyncExternalStore } from "react";
import styles from "./Toast.module.css";

// 모바일 셸 전용 짧은 알림. 저장·삭제 결과처럼 화면이 닫힌 뒤에 알려야 하는 것만 쓴다.
// 폼 안의 오류는 토스트 대신 그 자리(시트 하단)에 보여 준다.

type ToastTone = "info" | "error";

interface ToastState {
  id: number;
  message: string;
  tone: ToastTone;
}

const SHOW_MS = 2600;

let current: ToastState | null = null;
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function showToast(message: string, tone: ToastTone = "info"): void {
  current = { id: ++seq, message, tone };
  emit();
}

/** 저장·삭제 실패 공통 문구. */
export function showSaveError(): void {
  showToast("저장하지 못했어요. 잠시 후 다시 시도해 주세요.", "error");
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const getSnapshot = () => current;
const getServerSnapshot = () => null;

/** MobileApp 이 한 번 붙인다. 라이브 영역은 항상 DOM 에 둬야 낭독된다. */
export function ToastHost() {
  const toast = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    if (!toast) return undefined;
    const t = window.setTimeout(() => {
      if (current?.id === toast.id) {
        current = null;
        emit();
      }
    }, SHOW_MS);
    return () => window.clearTimeout(t);
  }, [toast]);

  return (
    <div className={styles.host} role="status" aria-live="polite">
      {toast && (
        <p
          key={toast.id}
          className={`${styles.toast} ${toast.tone === "error" ? styles.error : ""}`}
        >
          {toast.message}
        </p>
      )}
    </div>
  );
}
