"use client";

import { ResizableSticky } from "@/components/ResizableSticky";
import { useLayoutEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { Button, Card } from "@/components/ui";
import { cx } from "@/components/ui/cx";
import type { StickyColor, StickyNote } from "@/types";
import {
  STICKY_COLORS,
  useStickyNotes,
  stickyDateLabel,
  stickyAuthorLabel,
} from "@/data/sticky-notes";
import { getDataSource } from "@/data/source";
import { DELETE_FAILED } from "@/hooks/useFormAction";
import { useQueuedPatch } from "@/hooks/useQueuedPatch";
import { SaveError } from "./BoardPanel";
import { DailyLogCard } from "./DailyLogCard";
import { PinnedInfoCard } from "./PinnedInfoCard";
import styles from "./StickyNotes.module.css";

interface ClassNameProps {
  /** 바깥 래퍼에 합쳐지는 className (그리드 배치용) */
  className?: string;
}

// ============================================================
// 내 보드 — 스티커 메모 · 오늘의 한 줄 · 자주 쓰는 정보를 한 판에 붙여 둔다
// ============================================================
export type DeskBoardProps = ClassNameProps;

export function DeskBoard({ className }: DeskBoardProps) {
  const { data: notes, upsert, remove, quota } = useStickyNotes();
  const repository = getDataSource().stickyNotes;
  const [activeColor, setActiveColor] = useState<StickyColor>("yellow");
  const adding = useRef(false);
  const [creating, setCreating] = useState(false);
  const [addFailed, setAddFailed] = useState(false);
  const isFull = !quota.canAdd;

  const addNote = async () => {
    if (adding.current || repository.store.getSnapshot().length >= quota.limit) return;
    adding.current = true;
    setCreating(true);
    setAddFailed(false);
    try {
      await upsert({
        color: activeColor,
        title: "새 메모",
        text: "",
        date: new Date().toISOString(),
        author: "나",
      });
    } catch {
      setAddFailed(true);
    } finally {
      adding.current = false;
      setCreating(false);
    }
  };

  const patchNote = async (id: StickyNote["id"], patch: StickyDraft) => {
    const latest = repository.store.getSnapshot().find((note) => note.id === id);
    if (!latest) throw new Error("Sticky note is no longer available");
    await upsert({ ...latest, ...patch });
  };

  return (
    <Card
      as="section"
      padding="sm"
      className={cx(styles.deskBoard, className)}
      heading="내 보드"
      actions={
        <>
          <span className={styles.count}>
            스티커 {notes.length} / {quota.limit}
          </span>
          <div className={styles.colorPick} role="group" aria-label="새 스티커 색">
            {STICKY_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                className={cx(styles.swatch, styles[c.value])}
                aria-pressed={activeColor === c.value}
                aria-label={c.label}
                title={c.label}
                onClick={() => setActiveColor(c.value)}
              />
            ))}
          </div>
          <Button
            size="sm"
            onClick={addNote}
            disabled={creating || isFull}
            title={quota.message || undefined}
          >
            <Icon name="plus" size={16} />
            스티커
          </Button>
        </>
      }
    >
      <div className={styles.surface}>
        {notes.length > quota.limit && <p role="status">{quota.message}</p>}
        {addFailed && <SaveError onRetry={() => void addNote()} />}
        {notes.length === 0 ? (
          <button type="button" className={styles.emptySlot} onClick={addNote} disabled={creating}>
            <Icon name="plus" size={16} />
            스티커 메모 붙이기
          </button>
        ) : (
          <ul className={styles.board}>
            {notes.map((n) => (
              <StickyCard key={n.id} note={n} onRemove={remove} onPatch={patchNote} />
            ))}
          </ul>
        )}
        <div className={styles.papers}>
          <DailyLogCard onBoard />
          <PinnedInfoCard onBoard />
        </div>
      </div>
    </Card>
  );
}

type StickyDraft = Partial<Pick<StickyNote, "title" | "text">>;

interface StickyCardProps {
  note: StickyNote;
  onRemove: (id: StickyNote["id"]) => Promise<void>;
  onPatch: (id: StickyNote["id"], patch: StickyDraft) => Promise<void>;
}

// 입력 중에는 로컬 draft만 갱신하고 blur 시점에 1회 commit. (IME 안전)
function StickyCard({ note, onRemove, onPatch }: StickyCardProps) {
  const [draft, setDraft] = useState<StickyDraft>({});
  const [deleteFailed, setDeleteFailed] = useState(false);
  const [removing, setRemoving] = useState(false);
  const deleting = useRef(false);
  const { save, saving, failed, isWriting } = useQueuedPatch(async (patch: StickyDraft) => {
    await onPatch(note.id, patch);
    setDraft((current) => {
      const next = { ...current };
      if (patch.title === current.title) delete next.title;
      if (patch.text === current.text) delete next.text;
      return next;
    });
  });
  const title = draft.title ?? note.title ?? "";
  const text = draft.text ?? note.text;

  const deleteNote = async () => {
    if (isWriting() || deleting.current) return;
    deleting.current = true;
    setRemoving(true);
    setDeleteFailed(false);
    try {
      await onRemove(note.id);
    } catch {
      setDeleteFailed(true);
    } finally {
      deleting.current = false;
      setRemoving(false);
    }
  };

  // 본문 높이를 내용에 맞춘다. 상한(max-height)을 넘으면 CSS 가 스크롤로 바꾼다.
  const textRef = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el) return;
    const fitHeight = () => {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    };
    fitHeight();
    let width = el.offsetWidth;
    const observer = new ResizeObserver(() => {
      const nextWidth = el.offsetWidth;
      if (width === nextWidth) return;
      width = nextWidth;
      fitHeight();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [text]);

  return (
    <ResizableSticky note={note} className={cx(styles.sticky, styles[note.color])}>
      <div className={styles.stickyHead}>
        <input
          className={styles.stickyTitle}
          value={title}
          readOnly={removing}
          onChange={(event) => {
            const title = event.target.value;
            setDraft((current) => ({ ...current, title }));
          }}
          onBlur={() => {
            if (!deleting.current && draft.title !== undefined) void save({ title });
          }}
          placeholder="제목"
          title={title || undefined}
          aria-label="스티커 제목"
        />
        <button
          type="button"
          className={styles.stickyClose}
          onClick={deleteNote}
          disabled={saving || removing}
          aria-label={`"${note.title || "제목 없음"}" 스티커 떼기`}
        >
          <Icon name="x" size={16} />
        </button>
      </div>
      <textarea
        ref={textRef}
        className={styles.stickyText}
        value={text}
        readOnly={removing}
        onChange={(event) => {
          const text = event.target.value;
          setDraft((current) => ({ ...current, text }));
        }}
        onBlur={() => {
          if (!deleting.current && draft.text !== undefined) void save({ text });
        }}
        placeholder="메모를 적어 주세요"
        aria-label="스티커 내용"
        rows={3}
      />
      {failed && <SaveError onRetry={() => { if (!deleting.current) void save(draft); }} />}
      {deleteFailed && <p className={styles.saveError} role="alert">{DELETE_FAILED}</p>}
      <div className={styles.stickyFoot}>
        <span>{stickyAuthorLabel(note)}</span>
        <span>{stickyDateLabel(note)}</span>
      </div>
    </ResizableSticky>
  );
}
