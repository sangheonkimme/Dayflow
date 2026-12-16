"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { Button, EmptyState, Field, IconButton } from "@/components/ui";
import { cx } from "@/components/ui/cx";
import { usePinnedInfo, type PinnedInfo } from "@/data/pinned-info";
import { DELETE_FAILED, SAVE_FAILED } from "@/hooks/useFormAction";
import { Panel, type PaperProps } from "./BoardPanel";
import styles from "./StickyNotes.module.css";

function usePinDraft() {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const writing = useRef(false);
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

  const cancel = () => {
    setDraft(null);
    setError("");
  };
  return { draft, setDraft, saving, error, cancel, run };
}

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
  const { draft, setDraft, saving, error, cancel, run } = usePinDraft();
  const addPin = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = draft?.trim();
    if (value) void run(() => upsert({ label: "", value }), SAVE_FAILED);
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
          <Button size="sm" disabled={saving} onClick={cancel}>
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
  const { draft, setDraft, saving, error, cancel, run } = usePinDraft();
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

  const close = () => {
    const text = draft?.trim();
    if (text == null) return;
    if (text === line.trim()) {
      cancel();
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
      cancel();
    }
  };

  return (
    <li className={styles.pin}>
      {editing ? (
        <input
          className={cx(styles.pinInput, styles.pinValue)}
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
          className={cx(styles.pinText, styles.pinValue)}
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
