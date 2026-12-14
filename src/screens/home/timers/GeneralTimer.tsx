"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { Button, Chip } from "@/components/ui";
import { TIMER_PRESETS } from "@/data/lookups";
import { TimerDial } from "./TimerDial";
import { formatClock } from "./usePomodoro";
import styles from "./timers.module.css";

export function GeneralTimer() {
  const [duration, setDuration] = useState(5 * 60);
  const [remaining, setRemaining] = useState(5 * 60);
  const [running, setRunning] = useState(false);
  const [activePreset, setActivePreset] = useState(5);

  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => {
      setRemaining((r) => (r <= 1 ? 0 : r - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (running && remaining === 0) setRunning(false);
  }, [running, remaining]);

  const setPreset = (m: number) => {
    setDuration(m * 60);
    setRemaining(m * 60);
    setRunning(false);
    setActivePreset(m);
  };

  const toggle = () => {
    if (!running && remaining === 0) setRemaining(duration);
    setRunning(!running);
  };

  return (
    <div className={styles.panel}>
      <div className={styles.presetRow} role="group" aria-label="빠른 설정">
        {TIMER_PRESETS.map((p) => (
          <Chip
            key={p}
            size="sm"
            selected={activePreset === p}
            onClick={() => setPreset(p)}
          >
            {p}분
          </Chip>
        ))}
      </div>
      <TimerDial
        progress={duration ? remaining / duration : 0}
        time={formatClock(remaining)}
        caption={`총 ${Math.floor(duration / 60)}분`}
      />
      <div className={styles.controls}>
        <Button variant="primary" size="sm" onClick={toggle}>
          <Icon name={running ? "pause" : "play"} size={16} />
          {running ? "일시정지" : "시작"}
        </Button>
        <Button
          size="sm"
          onClick={() => {
            setRemaining(duration);
            setRunning(false);
          }}
        >
          <Icon name="reset" size={16} />
          초기화
        </Button>
      </div>
    </div>
  );
}
