"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { Button, Segmented } from "@/components/ui";
import { useEscapeKey } from "@/lib/useEscapeKey";
import { GeneralTimer } from "@/screens/home/timers/GeneralTimer";
import { Pomodoro } from "@/screens/home/timers/Pomodoro";
import { Stopwatch } from "@/screens/home/timers/Stopwatch";
import { formatClock, usePomodoro } from "@/screens/home/timers/usePomodoro";
import styles from "./FocusTimer.module.css";

type TimerTab = "pomodoro" | "timer" | "stopwatch";

const TABS = [
  { value: "pomodoro", label: "포모도로" },
  { value: "timer", label: "타이머" },
  { value: "stopwatch", label: "스톱워치" },
] as const;

export interface FocusTimerProps {
  /** 바깥 래퍼에 합쳐지는 className */
  className?: string;
}

/**
 * 홈 상단 줄의 "집중 25:00" 알약 버튼 + 타이머 3종 팝오버.
 * 팝오버를 닫아도 타이머가 계속 돌도록 패널은 늘 마운트해 두고 hidden 으로만 숨긴다.
 * 포모도로 상태는 알약에 남은 시간을 보여주려고 여기서 들고 있다.
 */
export function FocusTimer({ className }: FocusTimerProps) {
  const pomodoro = usePomodoro();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<TimerTab>("pomodoro");
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  const closeAndFocus = useCallback(() => {
    setOpen(false);
    buttonRef.current?.focus();
  }, []);
  useEscapeKey(closeAndFocus, open);

  // 바깥을 누르면 닫는다(포커스는 누른 곳으로 가게 둔다).
  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const label = pomodoro.mode === "focus" ? "집중" : "휴식";

  return (
    <div ref={rootRef} className={className ? `${styles.root} ${className}` : styles.root}>
      <Button
        ref={buttonRef}
        className={styles.pill}
        aria-expanded={open}
        aria-controls={panelId}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
      >
        {pomodoro.running ? (
          <span className={styles.liveDot} aria-hidden="true" />
        ) : (
          <Icon name="timer" size={16} />
        )}
        <span>
          {label} <span className={styles.clock}>{formatClock(pomodoro.remaining)}</span>
        </span>
        {pomodoro.running && <span className={styles.srOnly}>진행 중</span>}
      </Button>

      <div
        id={panelId}
        role="dialog"
        aria-label="집중 타이머"
        className={styles.panel}
        hidden={!open}
      >
        <Segmented<TimerTab>
          aria-label="타이머 종류"
          size="sm"
          block
          value={tab}
          onChange={setTab}
          options={TABS}
        />
        <div className={styles.pane} hidden={tab !== "pomodoro"}>
          <Pomodoro timer={pomodoro} />
        </div>
        <div className={styles.pane} hidden={tab !== "timer"}>
          <GeneralTimer />
        </div>
        <div className={styles.pane} hidden={tab !== "stopwatch"}>
          <Stopwatch />
        </div>
      </div>
    </div>
  );
}
