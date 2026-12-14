"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { Badge, Button, IconButton } from "@/components/ui";
import { TimerDial } from "./TimerDial";
import styles from "./timers.module.css";

const pad2 = (n: number) => String(n).padStart(2, "0");

export function Stopwatch() {
  const [ms, setMs] = useState(0);
  const [running, setRunning] = useState(false);
  const [laps, setLaps] = useState<number[]>([]);

  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => setMs((m) => m + 10), 10);
    return () => clearInterval(id);
  }, [running]);

  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const cs = Math.floor((ms % 1000) / 10);

  return (
    <div className={styles.panel}>
      <div className={styles.head}>
        <span className={styles.meta}>랩 {laps.length}개</span>
        {running && <Badge tone="highlight">측정 중</Badge>}
      </div>
      <TimerDial
        compact
        time={`${pad2(m)}:${pad2(s)}.${pad2(cs)}`}
        caption={running ? "측정 중" : "정지"}
      />
      <div className={styles.controls}>
        <Button variant="primary" size="sm" onClick={() => setRunning(!running)}>
          <Icon name={running ? "pause" : "play"} size={16} />
          {running ? "정지" : "시작"}
        </Button>
        <Button size="sm" onClick={() => setLaps([...laps, ms])} disabled={!running}>
          기록
        </Button>
        <IconButton
          size="sm"
          aria-label="스톱워치 초기화"
          onClick={() => {
            setMs(0);
            setLaps([]);
            setRunning(false);
          }}
        >
          <Icon name="reset" size={16} />
        </IconButton>
      </div>
    </div>
  );
}
