// ============================================================
// useDataModeStore — 데이터 소스 모드 (live | mock)
// ============================================================
//
// 'live'  — 실제 Supabase 연결 (인증된 사용자 데이터, 기본값)
// 'mock'  — 시드 기반 in-memory (시연/디자인 QA 전용, TweaksPanel에서 opt-in)
//
// 개발용 dev:demo에서만 시드로 시작한다. 모드 변경은 새로고침 시 초기화된다.

import { create } from "zustand";

export type DataMode = "live" | "mock";

interface DataModeState {
  mode: DataMode;
  setMode: (mode: DataMode) => void;
  toggle: () => void;
}

export const useDataModeStore = create<DataModeState>((set) => ({
  mode: process.env.NODE_ENV === "development" &&
    process.env.NEXT_PUBLIC_DAYFLOW_DEMO === "1" &&
    !process.env.NEXT_PUBLIC_SUPABASE_URL &&
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    ? "mock"
    : "live",
  setMode: (mode) => set({ mode }),
  toggle: () => set((s) => ({ mode: s.mode === "mock" ? "live" : "mock" })),
}));
