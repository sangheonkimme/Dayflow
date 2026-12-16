"use client";

import { useState } from "react";
import { Field } from "@/components/ui";
import type { DailyLog } from "@/data/daily-log";
import { MOODS } from "@/data/lookups";
import { getDataSource } from "@/data/source";
import { useRepositoryQuery } from "@/data/useRepositoryQuery";
import { useQueuedPatch } from "@/hooks/useQueuedPatch";
import { toLocalYmd } from "@/lib/date";
import { Panel, SaveError, type PaperProps } from "./BoardPanel";
import styles from "./StickyNotes.module.css";

const MAX_ONE_LINE = 80;

export type DailyLogCardProps = PaperProps;

export function DailyLogCard({ className, onBoard }: DailyLogCardProps) {
  const now = new Date();
  const date = toLocalYmd(now);
  const repository = getDataSource().dailyLog;
  const { data, upsert } = useRepositoryQuery(repository);
  const entry = data.find((log) => log.id === date);
  const [draft, setDraft] = useState<string>();
  const { save, failed } = useQueuedPatch(async (patch: Partial<Pick<DailyLog, "mood" | "oneLine">>) => {
    const latest = repository.store.getSnapshot().find((log) => log.id === date);
    await upsert({ id: date, date, mood: "calm", oneLine: "", ...latest, ...patch });
    if (patch.oneLine !== undefined) {
      setDraft((current) => current === patch.oneLine ? undefined : current);
    }
  });
  const mood = entry?.mood;
  const value = draft ?? entry?.oneLine ?? "";
  const commit = () => { if (draft !== undefined) void save({ oneLine: draft }); };
  const count = `${value.length} / ${MAX_ONE_LINE}`;
  const placeholder = "오늘 어땠어요? 한 줄로 남겨 보세요";

  return (
    <Panel
      onBoard={onBoard}
      className={className}
      heading="오늘의 한 줄"
      actions={
        // toISOString 은 UTC 라 오전 9시 전엔 어제가 된다 — 로컬 날짜를 쓴다.
        <time className={styles.count} dateTime={date}>
          {now.getMonth() + 1}월 {now.getDate()}일
        </time>
      }
    >
      <div
        className={styles.moodPick}
        role="group"
        aria-label="오늘 기분"
      >
        {MOODS.map((m) => (
          <button
            key={m.value}
            type="button"
            className={styles.mood}
            aria-pressed={mood === m.value}
            onClick={() => void save({ mood: m.value })}
          >
            {m.label}
          </button>
        ))}
      </div>
      {onBoard ? (
        // 종이 자체가 입력칸이다 — 상자 안에 상자를 또 두지 않는다.
        <>
          <textarea
            className={styles.lineText}
            aria-label="오늘의 한 줄"
            value={value}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            placeholder={placeholder}
            maxLength={MAX_ONE_LINE}
            rows={3}
          />
          <div className={styles.lineFoot}>{count}</div>
        </>
      ) : (
        <Field label="오늘의 한 줄" hideLabel hint={count}>
          <textarea
            value={value}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            placeholder={placeholder}
            maxLength={MAX_ONE_LINE}
            rows={2}
          />
        </Field>
      )}
      {failed && <SaveError onRetry={() => void save(draft === undefined ? undefined : { oneLine: draft })} />}
    </Panel>
  );
}
