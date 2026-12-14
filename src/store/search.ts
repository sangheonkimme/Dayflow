// ============================================================
// useSearchStore — 전체 검색(⌘K) 오버레이 열림 상태
// ============================================================
//
// 오버레이는 dashboard layout 이 그리지만, 여는 버튼은 각 화면(홈 상단 줄 등)에 있다.
// layout 의 useState 로는 화면 쪽에서 열 방법이 없어 store 로 올렸다.

import { create } from "zustand";

interface SearchState {
  open: boolean;
  setOpen: (open: boolean) => void;
}

export const useSearchStore = create<SearchState>((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}));
