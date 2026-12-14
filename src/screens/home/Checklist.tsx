"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Icon } from "@/components/Icon";
import { Card, EmptyState, Field, IconButton } from "@/components/ui";
import { useChecklist } from "@/data/checklist";
import type { ChecklistTask } from "@/types";
import styles from "./Checklist.module.css";

const MAX_TASKS = 7;

export interface ChecklistProps {
  /** 바깥 Card 에 합쳐지는 className (그리드 배치용) */
  className?: string;
}

/** 홈 "오늘 할 일" 압축 카드 — 추가(최대 7개)·완료 토글·삭제. */
export function Checklist({ className }: ChecklistProps) {
  const { data: tasks, upsert, remove } = useChecklist();
  const [input, setInput] = useState("");

  const isFull = tasks.length >= MAX_TASKS;

  // 미완료 → 완료 순서로 분리.
  // 미완료: 입력 순서 유지. 완료: completedAt 오름차순(먼저 완료한 게 위, 최근 완료가 하단).
  const { pending, completed } = useMemo(() => {
    const pending = tasks.filter((t) => !t.done);
    const completed = tasks
      .filter((t) => t.done)
      .slice()
      .sort((a, b) => (a.completedAt ?? "").localeCompare(b.completedAt ?? ""));
    return { pending, completed };
  }, [tasks]);

  const toggle = (t: ChecklistTask) => {
    const nextDone = !t.done;
    upsert({
      ...t,
      done: nextDone,
      completedAt: nextDone ? new Date().toISOString() : undefined,
    });
  };

  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || isFull) return;
    upsert({ id: Date.now(), text, done: false, time: "지금" });
    setInput("");
  };

  const renderTask = (t: ChecklistTask) => (
    <li key={t.id} className={t.done ? `${styles.task} ${styles.done}` : styles.task}>
      <label className={styles.taskMain}>
        <input
          type="checkbox"
          className={styles.check}
          checked={t.done}
          onChange={() => toggle(t)}
        />
        <span className={styles.taskLabel}>{t.text}</span>
        {t.time && <span className={styles.taskMeta}>{t.time}</span>}
      </label>
      <IconButton
        size="sm"
        variant="ghost"
        className={styles.taskDel}
        aria-label={`"${t.text}" 삭제`}
        onClick={() => remove(t.id)}
      >
        <Icon name="trash" size={16} />
      </IconButton>
    </li>
  );

  return (
    <Card
      as="section"
      padding="sm"
      className={className ? `${styles.card} ${className}` : styles.card}
      heading="오늘 할 일"
      actions={
        <span className={styles.count}>
          {tasks.length === 0
            ? `최대 ${MAX_TASKS}개`
            : pending.length === 0
              ? "모두 끝냈어요"
              : `${pending.length}개 남음`}
        </span>
      }
    >
      <form className={styles.addTask} onSubmit={add}>
        <Field label="새 할 일" hideLabel className={styles.addField}>
          <input
            placeholder={
              isFull
                ? `최대 ${MAX_TASKS}개예요. 완료하거나 지워 주세요`
                : "할 일을 입력하고 Enter"
            }
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={isFull}
          />
        </Field>
        <IconButton
          type="submit"
          aria-label="할 일 추가"
          disabled={isFull || !input.trim()}
        >
          <Icon name="plus" size={18} />
        </IconButton>
      </form>

      {tasks.length === 0 ? (
        <EmptyState
          compact
          title="오늘 할 일이 비어 있어요"
          description="위 칸에 적고 Enter 를 눌러 추가해요."
        />
      ) : (
        <ul className={styles.tasks}>
          {pending.map(renderTask)}
          {completed.length > 0 && pending.length > 0 && (
            <li className={styles.divider} aria-hidden="true">
              완료 {completed.length}
            </li>
          )}
          {completed.map(renderTask)}
        </ul>
      )}
    </Card>
  );
}
