"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import { Icon } from "@/components/Icon";
import { Card, EmptyState, Field, IconButton } from "@/components/ui";
import { useChecklist } from "@/data/checklist";
import { DELETE_FAILED, SAVE_FAILED } from "@/hooks/useFormAction";
import type { ChecklistTask } from "@/types";
import styles from "./Checklist.module.css";

export interface ChecklistProps {
  /** 바깥 Card 에 합쳐지는 className (그리드 배치용) */
  className?: string;
}

/**
 * 홈 "오늘 할 일" 압축 카드 — 추가·완료 토글·삭제.
 * 개수 제한은 두지 않는다. 모바일 홈과 데이터 계층에는 제한이 없어서, PC 에만 상한을 두면
 * 이미 있는 할 일이 상한보다 많을 때 머리의 "N개 남음" 과 "최대 N개" 안내가 어긋났다.
 */
export function Checklist({ className }: ChecklistProps) {
  const { data: tasks, upsert, remove } = useChecklist();
  const [input, setInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const writing = useRef(false);

  const run = async (work: () => Promise<unknown>, failure: string) => {
    if (writing.current) return;
    writing.current = true;
    setSaving(true);
    setError("");
    try {
      await work();
    } catch {
      setError(failure);
    } finally {
      writing.current = false;
      setSaving(false);
    }
  };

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
    void run(() => upsert({
      ...t,
      done: nextDone,
      completedAt: nextDone ? new Date().toISOString() : undefined,
    }), SAVE_FAILED);
  };

  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;
    void run(async () => {
      await upsert({ text, done: false, time: "지금" });
      setInput((current) => current.trim() === text ? "" : current);
    }, SAVE_FAILED);
  };

  const renderTask = (t: ChecklistTask) => (
    <li id={`todo-${t.id}`} tabIndex={-1} key={t.id} className={t.done ? `${styles.task} ${styles.done}` : styles.task}>
      <label className={styles.taskMain}>
        <input
          type="checkbox"
          className={styles.check}
          checked={t.done}
          disabled={saving}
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
        disabled={saving}
        onClick={() => void run(() => remove(t.id), DELETE_FAILED)}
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
        tasks.length > 0 ? (
          <span className={styles.count}>
            {pending.length === 0 ? "모두 끝냈어요" : `${pending.length}개 남음`}
          </span>
        ) : undefined
      }
    >
      <form className={styles.addTask} onSubmit={add}>
        <Field label="새 할 일" hideLabel className={styles.addField}>
          <input
            placeholder="할 일을 입력하고 Enter"
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
        </Field>
        <IconButton
          type="submit"
          aria-label="할 일 추가"
          disabled={saving || !input.trim()}
        >
          <Icon name="plus" size={18} />
        </IconButton>
      </form>
      {error && <p className={styles.error} role="alert">{error}</p>}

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
