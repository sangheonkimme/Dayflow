"use client";

import { createSaveQueue, type SaveStatus } from "@/lib/saveQueue";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { Button, Card, EmptyState, Field, IconButton } from "@/components/ui";
import { toLocalYmd } from "@/lib/date";
import type { StickyColor, StickyNote } from "@/types";
import {
  MAX_STICKIES,
  STICKY_COLORS,
  useStickyNotes,
  stickyDateLabel,
  stickyAuthorLabel,
} from "@/data/sticky-notes";
import type { DailyLog } from "@/data/daily-log";
import { getDataSource } from "@/data/source";
import { useRepositoryQuery } from "@/data/useRepositoryQuery";
import { usePinnedInfo, type PinnedInfo } from "@/data/pinned-info";
import { MOODS } from "@/data/lookups";
import { DELETE_FAILED, SAVE_FAILED } from "@/hooks/useFormAction";
import styles from "./StickyNotes.module.css";

const MAX_ONE_LINE = 80;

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

/** 연속 편집을 같은 행에 순서대로 적용하고 실패한 변경을 다시 시도한다. */
function useQueuedPatch<Patch extends object>(persist: (patch: Patch) => Promise<void>) {
  const latest = useRef(persist);
  useLayoutEffect(() => { latest.current = persist; }, [persist]);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [queue] = useState(() => createSaveQueue<Patch>((patch) => latest.current(patch), setStatus));
  return {
    save: (patch?: Patch) => patch ? queue.save(patch) : queue.flush(),
    saving: status === "saving",
    failed: status === "error",
    isWriting: queue.isWriting,
  };
}

function SaveError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className={styles.saveError}>
      <span role="alert">{SAVE_FAILED}</span>
      <Button size="sm" onClick={onRetry}>다시 저장</Button>
    </div>
  );
}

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
  const repository = getDataSource().stickyNotes;
  const [activeColor, setActiveColor] = useState<StickyColor>("yellow");
  const adding = useRef(false);
  const [creating, setCreating] = useState(false);
  const [addFailed, setAddFailed] = useState(false);
  const isFull = notes.length >= MAX_STICKIES;

  const addNote = async () => {
    if (adding.current || repository.store.getSnapshot().length >= MAX_STICKIES) return;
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
      className={join(styles.deskBoard, className)}
      heading="내 보드"
      actions={
        <>
          <span className={styles.count}>
            스티커 {notes.length} / {MAX_STICKIES}
          </span>
          <div className={styles.colorPick} role="group" aria-label="새 스티커 색">
            {STICKY_COLORS.map((c) => (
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
            disabled={creating || isFull}
            title={isFull ? "스티커는 3장까지 붙일 수 있어요" : undefined}
          >
            <Icon name="plus" size={16} />
            스티커
          </Button>
        </>
      }
    >
      <div className={styles.surface}>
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
    <li className={join(styles.sticky, styles[note.color])}>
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
    </li>
  );
}

// ============================================================
// 오늘의 한 줄 (daily-log)
// ============================================================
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
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const writing = useRef(false);
  const addPin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = draft?.trim();
    if (!value || writing.current) return;
    writing.current = true;
    setSaving(true);
    setError("");
    try {
      await upsert({ label: "", value });
      setDraft(null);
    } catch {
      setError(SAVE_FAILED);
    } finally {
      writing.current = false;
      setSaving(false);
    }
  };

  return (
    <Panel
      onBoard={onBoard}
      className={className}
      heading="자주 쓰는 정보"
      actions={
        <Button size="sm" variant="ghost" onClick={() => setDraft("")} disabled={draft !== null}>
          <Icon name="plus" size={16} />
          추가
        </Button>
      }
    >
      {draft !== null && (
        <form className={styles.pinForm} onSubmit={addPin}>
          <Field label="자주 쓰는 정보">
            <input autoFocus readOnly={saving} value={draft} onChange={(event) => setDraft(event.target.value)} />
          </Field>
          <Button type="submit" variant="primary" size="sm" disabled={saving || !draft.trim()}>
            저장
          </Button>
          <Button size="sm" disabled={saving} onClick={() => {
            setDraft(null);
            setError("");
          }}>
            취소
          </Button>
          {error && <p role="alert">{error}</p>}
        </form>
      )}
      {pins.length === 0 && draft === null && (
        <EmptyState
          compact
          title="꽂아 둔 정보가 없어요"
          description="계좌번호나 주소처럼 자주 꺼내 쓰는 걸 적어 두세요."
        />
      )}
      {pins.length > 0 && (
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
    </Panel>
  );
}

interface PinRowProps {
  pin: Pin;
  onRemove: () => Promise<unknown>;
  onUpdate: (next: Pin) => Promise<unknown>;
}

function PinRow({ pin, onRemove, onUpdate }: PinRowProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const writing = useRef(false);
  const editing = draft !== null;
  const textButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  useLayoutEffect(() => {
    if (!editing && restoreFocus.current) {
      restoreFocus.current = false;
      if (document.activeElement === document.body) textButton.current?.focus({ preventScroll: true });
    }
  }, [editing]);
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    },
    [],
  );

  const line = pinLine(pin);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(line);
    } catch {
      window.prompt("아래 내용을 복사해 주세요", line);
      return;
    }
    setCopied(true);
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(false), 1100);
  };

  const run = async (work: () => Promise<unknown>, failure: string) => {
    if (writing.current) return;
    writing.current = true;
    setSaving(true);
    setError("");
    try {
      await work();
      setDraft(null);
    } catch {
      setError(failure);
    } finally {
      writing.current = false;
      setSaving(false);
    }
  };

  const close = () => {
    const text = draft?.trim();
    if (text == null) return;
    if (text === line.trim()) {
      setDraft(null);
    } else if (!text) {
      void run(onRemove, DELETE_FAILED);
    } else {
      void run(() => onUpdate({ ...pin, label: "", value: text }), SAVE_FAILED);
    }
  };

  const onEditKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Enter") {
      e.preventDefault();
      restoreFocus.current = true;
      close();
    } else if (e.key === "Escape" && !saving) {
      restoreFocus.current = true;
      setDraft(null);
      setError("");
    }
  };

  return (
    <li className={styles.pin}>
      {editing ? (
        <input
          className={join(styles.pinInput, styles.pinValue)}
          value={draft}
          readOnly={saving}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={close}
          onKeyDown={onEditKey}
          placeholder="예: 배송 주소"
          aria-label="자주 쓰는 정보"
          autoFocus
        />
      ) : (
        <button
          type="button"
          ref={textButton}
          className={join(styles.pinText, styles.pinValue)}
          onClick={() => setDraft(line)}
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
            disabled={saving}
            onClick={() => void run(onRemove, DELETE_FAILED)}
            aria-label={`"${line}" 삭제`}
          >
            <Icon name="trash" size={16} />
          </IconButton>
        </div>
      )}
      {error && (
        <div className={styles.pinError}>
          <p role="alert">{error}</p>
          {editing && <Button size="sm" disabled={saving} onClick={close}>다시 저장</Button>}
        </div>
      )}
      <span className={styles.srOnly} aria-live="polite">
        {copied ? "복사했어요" : ""}
      </span>
    </li>
  );
}
