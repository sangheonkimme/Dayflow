"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { Button, Card, Chip, EmptyState, Field, IconButton } from "@/components/ui";
import { useDraftField } from "@/lib/useDraftField";
import type { StickyColor, StickyNote } from "@/types";
import {
  useStickyNotes,
  stickyDateLabel,
  stickyAuthorLabel,
} from "@/data/sticky-notes";
import { useDailyLog } from "@/data/daily-log";
import { usePinnedInfo, type PinnedInfo } from "@/data/pinned-info";
import { MOODS } from "@/data/lookups";
import styles from "./StickyNotes.module.css";

const MAX_STICKIES = 3;
const MAX_ONE_LINE = 80;

const COLORS: ReadonlyArray<{ value: StickyColor; label: string }> = [
  { value: "yellow", label: "노랑" },
  { value: "pink", label: "분홍" },
  { value: "blue", label: "파랑" },
];

interface ClassNameProps {
  /** 바깥 Card 에 합쳐지는 className (그리드 배치용) */
  className?: string;
}

const join = (...names: Array<string | undefined | false>) =>
  names.filter(Boolean).join(" ");

// ============================================================
// 스티커 메모 — 압축형, 최대 3장
// ============================================================
export type StickyNotesProps = ClassNameProps;

export function StickyNotes({ className }: StickyNotesProps) {
  const { data: notes, upsert, remove } = useStickyNotes();
  const [activeColor, setActiveColor] = useState<StickyColor>("yellow");
  const isFull = notes.length >= MAX_STICKIES;

  const addNote = () => {
    if (isFull) return;
    upsert({
      id: Date.now(),
      color: activeColor,
      title: "새 메모",
      text: "",
      date: new Date().toISOString(),
      author: "나",
    });
  };

  const patchNote = (id: number, patch: Partial<StickyNote>) => {
    const n = notes.find((x) => x.id === id);
    if (!n) return;
    const hasChange = (Object.keys(patch) as Array<keyof StickyNote>).some(
      (k) => n[k] !== patch[k],
    );
    if (hasChange) upsert({ ...n, ...patch });
  };

  return (
    <Card
      as="section"
      padding="sm"
      className={join(styles.notesCard, className)}
      heading="스티커 메모"
      actions={
        <>
          <span className={styles.count}>
            {notes.length} / {MAX_STICKIES}
          </span>
          <div className={styles.colorPick} role="group" aria-label="새 메모 색">
            {COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                className={join(styles.swatch, styles[c.value])}
                aria-pressed={activeColor === c.value}
                aria-label={c.label}
                title={c.label}
                onClick={() => setActiveColor(c.value)}
              />
            ))}
          </div>
          <Button size="sm" onClick={addNote} disabled={isFull}>
            <Icon name="plus" size={16} />
            추가
          </Button>
        </>
      }
    >
      {notes.length === 0 ? (
        <button type="button" className={styles.emptySlot} onClick={addNote}>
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
    </Card>
  );
}

interface StickyCardProps {
  note: StickyNote;
  onRemove: (id: number) => void;
  onPatch: (id: number, patch: Partial<StickyNote>) => void;
}

// 입력 중에는 로컬 draft만 갱신하고 blur 시점에 1회 commit. (IME 안전)
function StickyCard({ note, onRemove, onPatch }: StickyCardProps) {
  const titleField = useDraftField<string>({
    value: note.title ?? "",
    onCommit: (next) => onPatch(note.id, { title: next }),
  });
  const textField = useDraftField<string>({
    value: note.text,
    onCommit: (next) => onPatch(note.id, { text: next }),
  });

  return (
    <li className={join(styles.sticky, styles[note.color])}>
      <div className={styles.stickyHead}>
        <input
          className={styles.stickyTitle}
          value={titleField.value}
          onChange={(e) => titleField.setDraft(e.target.value)}
          onBlur={titleField.commit}
          placeholder="제목"
          aria-label="스티커 제목"
        />
        <button
          type="button"
          className={styles.stickyClose}
          onClick={() => onRemove(note.id)}
          aria-label={`"${note.title || "제목 없음"}" 스티커 떼기`}
        >
          <Icon name="x" size={16} />
        </button>
      </div>
      <textarea
        className={styles.stickyText}
        value={textField.value}
        onChange={(e) => textField.setDraft(e.target.value)}
        onBlur={textField.commit}
        placeholder="메모를 적어 주세요"
        aria-label="스티커 내용"
        rows={3}
      />
      <div className={styles.stickyFoot}>
        <span>{stickyAuthorLabel(note)}</span>
        <span>{stickyDateLabel(note)}</span>
      </div>
    </li>
  );
}

// ============================================================
// 오늘의 한 줄 (daily-log)
// ============================================================
export type DailyLogCardProps = ClassNameProps;

export function DailyLogCard({ className }: DailyLogCardProps) {
  const { entry, setOneLine, setMood } = useDailyLog();
  const mood = entry?.mood ?? "fire";
  const {
    value: draft,
    setDraft,
    commit,
  } = useDraftField<string>({ value: entry?.oneLine ?? "", onCommit: setOneLine });

  const now = new Date();

  return (
    <Card
      as="section"
      padding="sm"
      className={join(styles.deskCard, className)}
      heading="오늘의 한 줄"
      actions={
        <time className={styles.count} dateTime={now.toISOString().slice(0, 10)}>
          {now.getMonth() + 1}월 {now.getDate()}일
        </time>
      }
    >
      <div className={styles.moodPick} role="group" aria-label="오늘 기분">
        {MOODS.map((m) => (
          <Chip
            key={m.value}
            size="sm"
            selected={mood === m.value}
            onClick={() => setMood(m.value)}
          >
            {m.label}
          </Chip>
        ))}
      </div>
      <Field
        label="오늘의 한 줄"
        hideLabel
        hint={`${draft.length} / ${MAX_ONE_LINE}`}
      >
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          placeholder="오늘 어땠어요? 한 줄로 남겨 보세요"
          maxLength={MAX_ONE_LINE}
          rows={2}
        />
      </Field>
    </Card>
  );
}

// ============================================================
// 자주 쓰는 정보 (pinned-info)
// ============================================================
export type PinnedInfoCardProps = ClassNameProps;

type Pin = PinnedInfo;

export function PinnedInfoCard({ className }: PinnedInfoCardProps) {
  const { data: pins, upsert, remove } = usePinnedInfo();
  const addPin = () => {
    upsert({ id: Date.now(), label: "새 항목", value: "내용을 적어 주세요" });
  };

  return (
    <Card
      as="section"
      padding="sm"
      className={join(styles.deskCard, className)}
      heading="자주 쓰는 정보"
      actions={
        <Button size="sm" variant="ghost" onClick={addPin}>
          <Icon name="plus" size={16} />
          추가
        </Button>
      }
    >
      {pins.length === 0 ? (
        <EmptyState
          compact
          title="꽂아 둔 정보가 없어요"
          description="계좌번호나 주소처럼 자주 꺼내 쓰는 걸 적어 두세요."
        />
      ) : (
        <ul className={styles.pinList}>
          {pins.map((p) => (
            <PinRow
              key={p.id}
              pin={p}
              onRemove={() => remove(p.id)}
              onUpdate={(next) => upsert(next)}
            />
          ))}
        </ul>
      )}
    </Card>
  );
}

interface PinRowProps {
  pin: Pin;
  onRemove: () => void;
  onUpdate: (next: Pin) => void;
}

function PinRow({ pin, onRemove, onUpdate }: PinRowProps) {
  // editing: null(보기) | "label"(라벨 편집) | "value"(내용 편집)
  const [editing, setEditing] = useState<null | "label" | "value">(null);
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    },
    [],
  );

  const labelField = useDraftField<string>({
    value: pin.label,
    onCommit: (next) => {
      if (next !== pin.label) onUpdate({ ...pin, label: next });
    },
  });
  const valueField = useDraftField<string>({
    value: pin.value,
    onCommit: (next) => {
      if (next !== pin.value) onUpdate({ ...pin, value: next });
    },
  });

  const copy = () => {
    void navigator.clipboard?.writeText(pin.value);
    setCopied(true);
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(false), 1100);
  };

  const close = () => {
    labelField.commit();
    valueField.commit();
    setEditing(null);
  };

  const onEditKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
  };

  return (
    <li className={styles.pin}>
      <div className={styles.pinBody}>
        {editing === "label" ? (
          <input
            className={join(styles.pinInput, styles.pinLabel)}
            value={labelField.value}
            onChange={(e) => labelField.setDraft(e.target.value)}
            onBlur={close}
            onKeyDown={onEditKey}
            placeholder="라벨"
            aria-label="라벨"
            autoFocus
          />
        ) : (
          <button
            type="button"
            className={join(styles.pinText, styles.pinLabel)}
            onClick={() => setEditing("label")}
            title="눌러서 라벨 고치기"
          >
            {pin.label || "라벨 없음"}
          </button>
        )}
        {editing === "value" ? (
          <input
            className={join(styles.pinInput, styles.pinValue)}
            value={valueField.value}
            onChange={(e) => valueField.setDraft(e.target.value)}
            onBlur={close}
            onKeyDown={onEditKey}
            placeholder="내용"
            aria-label={`${pin.label} 내용`}
            autoFocus
          />
        ) : (
          <button
            type="button"
            className={join(styles.pinText, styles.pinValue)}
            onClick={() => setEditing("value")}
            title="눌러서 내용 고치기"
          >
            {pin.value || "내용 없음"}
          </button>
        )}
      </div>
      {editing == null && (
        <div className={styles.pinActions}>
          <IconButton
            size="sm"
            variant="ghost"
            onClick={copy}
            aria-label={copied ? "복사했어요" : `${pin.label} 복사`}
          >
            <Icon name={copied ? "check" : "copy"} size={16} />
          </IconButton>
          <IconButton
            size="sm"
            variant="ghost"
            className={styles.pinDel}
            onClick={onRemove}
            aria-label={`${pin.label} 삭제`}
          >
            <Icon name="trash" size={16} />
          </IconButton>
        </div>
      )}
      <span className={styles.srOnly} aria-live="polite">
        {copied ? "복사했어요" : ""}
      </span>
    </li>
  );
}
