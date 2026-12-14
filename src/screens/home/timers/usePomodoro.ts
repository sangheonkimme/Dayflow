"use client";

import { useCallback, useEffect, useState } from "react";

export const POMODORO_FOCUS_SEC = 25 * 60;
export const POMODORO_BREAK_SEC = 5 * 60;

export type PomodoroMode = "focus" | "break";

/** 포모도로 상태 + 조작. FocusTimer 가 들고 있다가 알약 버튼과 팝오버 패널에 함께 넘긴다. */
export interface PomodoroTimer {
  mode: PomodoroMode;
  /** 남은 초 */
  remaining: number;
  /** 현재 모드의 전체 초 */
  total: number;
  running: boolean;
  /** 이번 화면에서 끝낸 집중 세션 수 (저장하지 않음) */
  sessions: number;
  toggle: () => void;
  switchMode: (mode: PomodoroMode) => void;
  reset: () => void;
}

const totalOf = (mode: PomodoroMode) =>
  mode === "focus" ? POMODORO_FOCUS_SEC : POMODORO_BREAK_SEC;

/** 초 → "MM:SS" */
export function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function usePomodoro(): PomodoroTimer {
  const [mode, setMode] = useState<PomodoroMode>("focus");
  const [remaining, setRemaining] = useState(POMODORO_FOCUS_SEC);
  const [running, setRunning] = useState(false);
  const [sessions, setSessions] = useState(0);

  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => {
      setRemaining((r) => (r <= 1 ? 0 : r - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [running]);

  // 0 에 닿으면 멈추고, 집중 모드였다면 세션 +1. (updater 안에서 부수효과를 내지 않도록 분리)
  useEffect(() => {
    if (!running || remaining > 0) return;
    setRunning(false);
    if (mode === "focus") setSessions((s) => s + 1);
  }, [running, remaining, mode]);

  const toggle = useCallback(() => {
    if (!running && remaining === 0) setRemaining(totalOf(mode));
    setRunning(!running);
  }, [running, remaining, mode]);

  const switchMode = useCallback((m: PomodoroMode) => {
    setMode(m);
    setRemaining(totalOf(m));
    setRunning(false);
  }, []);

  const reset = useCallback(() => {
    setRemaining(totalOf(mode));
    setRunning(false);
  }, [mode]);

  return {
    mode,
    remaining,
    total: totalOf(mode),
    running,
    sessions,
    toggle,
    switchMode,
    reset,
  };
}
