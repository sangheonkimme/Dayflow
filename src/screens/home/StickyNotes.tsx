"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { Button, Card, EmptyState, Field, IconButton } from "@/components/ui";
import { toLocalYmd } from "@/lib/date";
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
  /** 바깥 래퍼에 합쳐지는 className (그리드 배치용) */
  className?: string;
}

interface PaperProps extends ClassNameProps {
  /** 보드 위에 붙는 종이로 그린다(홈 보드). 없으면 혼자 서는 카드(모바일). */
  onBoard?: boolean;
}

const join = (...names: Array<string | undefined | false>) =>
  names.filter(Boolean).join(" ");

/** 카드 또는 보드 위 종이 — 머리줄(제목 + 오른쪽 동작)과 본문. */
function Panel({
  onBoard,
  heading,
  actions,
  className,
  children,
}: PaperProps & { heading: string; actions?: ReactNode; children: ReactNode }) {
  const headingId = useId();
  if (!onBoard) {
    return (
      <Card
        as="section"
        padding="sm"
        className={join(styles.deskCard, className)}
        heading={heading}
        actions={actions}
      >
        {children}
      </Card>
    );
  }
  return (
    <section className={join(styles.paper, className)} aria-labelledby={headingId}>
      <div className={styles.paperHead}>
        <h3 id={headingId} className={styles.paperTitle}>
          {heading}
        </h3>
        {actions}
      </div>
      {children}
    </section>
  );
}

// ============================================================
// 내 보드 — 스티커 메모(최대 3장) · 오늘의 한 줄 · 자주 쓰는 정보를 한 판에 붙여 둔다
// ============================================================
export type DeskBoardProps = ClassNameProps;

export function DeskBoard({ className }: DeskBoardProps) {
  const { data: notes, upsert, remove } = useStickyNotes();
  const [activeColor, setActiveColor] = useState<StickyColor>("yellow");
  const isFull = notes.length >= MAX_STICKIES;

  const addNote = () => {
    if (isFull) return;
    upsert({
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
      className={join(styles.deskBoard, className)}
      heading="내 보드"
      actions={
        <>
          <span className={styles.count}>
            스티커 {notes.length} / {MAX_STICKIES}
          </span>
          <div className={styles.colorPick} role="group" aria-label="새 스티커 색">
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
          <Button
            size="sm"
            onClick={addNote}
            disabled={isFull}
            title={isFull ? "스티커는 3장까지 붙일 수 있어요" : undefined}
          >
            <Icon name="plus" size={16} />
            스티커
          </Button>
        </>
      }
    >
      <div className={styles.surface}>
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
        <div className={styles.papers}>
          <DailyLogCard onBoard />
          <PinnedInfoCard onBoard />
        </div>
      </div>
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

  // 본문 높이를 내용에 맞춘다. 상한(max-height)을 넘으면 CSS 가 스크롤로 바꾼다.
  const textRef = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [textField.value]);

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
        ref={textRef}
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
export type DailyLogCardProps = PaperProps;

export function DailyLogCard({ className, onBoard }: DailyLogCardProps) {
  const { entry, setOneLine, setMood } = useDailyLog();
  const mood = entry?.mood ?? "fire";
  const {
    value: draft,
    setDraft,
    commit,
  } = useDraftField<string>({ value: entry?.oneLine ?? "", onCommit: setOneLine });

  const now = new Date();
  const count = `${draft.length} / ${MAX_ONE_LINE}`;
  const placeholder = "오늘 어땠어요? 한 줄로 남겨 보세요";

  return (
    <Panel
      onBoard={onBoard}
      className={className}
      heading="오늘의 한 줄"
      actions={
        // toISOString 은 UTC 라 오전 9시 전엔 어제가 된다 — 로컬 날짜를 쓴다.
        <time className={styles.count} dateTime={toLocalYmd(now)}>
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
            onClick={() => setMood(m.value)}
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
            value={draft}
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
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            placeholder={placeholder}
            maxLength={MAX_ONE_LINE}
            rows={2}
          />
        </Field>
      )}
    </Panel>
  );
}

// ============================================================
// 자주 쓰는 정보 (pinned-info)
// ============================================================
export type PinnedInfoCardProps = PaperProps;

type Pin = PinnedInfo;

/** 예전 데이터는 라벨과 내용이 따로 있다. 한 줄로 합쳐 보여 준다. */
function pinLine(pin: Pin): string {
  const label = pin.label?.trim();
  if (!label || label === "새 항목") return pin.value;
  return pin.value ? `${label} / ${pin.value}` : label;
}

export function PinnedInfoCard({ className, onBoard }: PinnedInfoCardProps) {
  const { data: pins, upsert, remove } = usePinnedInfo();
  // 방금 추가한 항목 — 바로 입력 상태로 연다.
  const [freshId, setFreshId] = useState<Pin["id"] | null>(null);
  const addPin = async () => {
    try {
      const saved = await upsert({ label: "", value: "" });
      setFreshId(saved.id);
    } catch {
      // 저장 실패 — 목록이 그대로라 사용자가 다시 누를 수 있다.
    }
  };

  return (
    <Panel
      onBoard={onBoard}
      className={className}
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
              startEditing={p.id === freshId}
              onRemove={() => remove(p.id)}
              onUpdate={(next) => upsert(next)}
            />
          ))}
        </ul>
      )}
    </Panel>
  );
}

interface PinRowProps {
  pin: Pin;
  /** 방금 추가한 항목이면 입력 상태로 시작한다. */
  startEditing?: boolean;
  onRemove: () => void;
  onUpdate: (next: Pin) => void;
}

function PinRow({ pin, startEditing = false, onRemove, onUpdate }: PinRowProps) {
  const [editing, setEditing] = useState(startEditing);
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    },
    [],
  );

  const line = pinLine(pin);
  const field = useDraftField<string>({
    value: line,
    onCommit: (next) => {
      const text = next.trim();
      // 한 줄로 합쳐 저장한다(라벨은 비운다).
      if (text) onUpdate({ ...pin, label: "", value: text });
    },
  });

  const copy = () => {
    void navigator.clipboard?.writeText(line);
    setCopied(true);
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(false), 1100);
  };

  const close = () => {
    setEditing(false);
    // 비워 두고 나가면 항목을 지운다 — 빈 줄이 남지 않게.
    if (!field.value.trim()) onRemove();
    else field.commit();
  };

  const onEditKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
  };

  return (
    <li className={styles.pin}>
      {editing ? (
        <input
          className={join(styles.pinInput, styles.pinValue)}
          value={field.value}
          onChange={(e) => field.setDraft(e.target.value)}
          onBlur={close}
          onKeyDown={onEditKey}
          placeholder="예: 노트북 비밀번호 / 1234"
          aria-label="자주 쓰는 정보"
          autoFocus
        />
      ) : (
        <button
          type="button"
          className={join(styles.pinText, styles.pinValue)}
          onClick={() => setEditing(true)}
          title="눌러서 고치기"
        >
          {line}
        </button>
      )}
      {!editing && (
        <div className={styles.pinActions}>
          <IconButton
            size="sm"
            variant="ghost"
            onClick={copy}
            aria-label={copied ? "복사했어요" : `"${line}" 복사`}
          >
            <Icon name={copied ? "check" : "copy"} size={16} />
          </IconButton>
          <IconButton
            size="sm"
            variant="ghost"
            className={styles.pinDel}
            onClick={onRemove}
            aria-label={`"${line}" 삭제`}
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
