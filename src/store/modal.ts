// ============================================================
// useModalStore — 글로벌 모달 상태 (tx/event)
// ============================================================
//
// 기존엔 App.tsx의 useState로 관리되어 콜백을 props drilling 해야 했다.
// Zustand로 올리면 어떤 컴포넌트에서도 직접 openTxn/openEvent 호출 가능.
// (현 단계는 인프라만 — App.tsx 수정. 페이지별 직접 호출은 점진 이전)

import { create } from "zustand";
import type { ModalState, TxnDraft, EventDraft } from "@/types";

interface ModalStoreState {
  modal: ModalState;
  /** quickText — 상단 빠른 기록 입력에서 넘어온 한 줄. 빠른 기록 모드의 초기값이 된다. */
  openTxn: (editing?: TxnDraft, quickText?: string) => void;
  openEvent: (editing?: EventDraft) => void;
  close: () => void;
}

export const useModalStore = create<ModalStoreState>((set) => ({
  modal: null,
  openTxn: (editing, quickText) =>
    set({ modal: { type: "txn", editing, quickText } }),
  openEvent: (editing) => set({ modal: { type: "event", editing } }),
  close: () => set({ modal: null }),
}));
