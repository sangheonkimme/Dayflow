"use client";
import { useId, useState, type FormEvent } from "react";
import { Icon } from "@/components/Icon";
import { Field } from "@/components/ui";
import { STICKY_COLORS, useStickyNotes } from "@/data/sticky-notes";
import { Sheet } from "@/screens/mobile/sheets/Sheet";
import { SheetFormActions } from "@/screens/mobile/sheets/SheetFormActions";
import { SAVE_FAILED, useSheetAction } from "@/screens/mobile/sheets/useSheetAction";
import type { StickyColor, StickyNote } from "@/types";
import f from "./forms.module.css";
import styles from "./StickySheet.module.css";

// 스티커 메모 붙이기·고치기·떼기. 저장 → useStickyNotes().upsert (PC 홈 StickyNotes 와 같은 모양),
// 떼기 → remove(id). 새 스티커는 id 를 넘기지 않는다.

export interface StickySheetProps {
  open: boolean;
  onClose: () => void;
  /** 있으면 고치기 모드 */
  editing?: StickyNote;
}

export function StickySheet({ open, onClose, editing }: StickySheetProps) {
  const { upsert, remove } = useStickyNotes();
  const action = useSheetAction(onClose);
  const { error, run, runDelete, close } = action;
  const formId = useId();
  const isEdit = editing != null;

  const [color, setColor] = useState<StickyColor>(editing?.color ?? "yellow");
  const [title, setTitle] = useState(editing?.title ?? "");
  const [text, setText] = useState(editing?.text ?? "");
  const [textError, setTextError] = useState("");

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const t = title.trim();
    const body = text.trim();
    if (!t && !body) {
      setTextError("제목이나 내용 중 하나는 적어 주세요");
      return;
    }
    void run(
      () =>
        upsert({
          ...editing,
          color,
          title: t,
          text: body,
          date: new Date().toISOString(),
          author: editing?.author ?? "나",
        }),
      isEdit ? "스티커를 고쳤어요" : "스티커를 붙였어요",
      SAVE_FAILED,
    );
  };

  const del = () => {
    if (!editing) return;
    void runDelete(
      () => remove(editing.id),
      "스티커를 뗐어요",
      "떼지 못했어요. 잠시 후 다시 시도해 주세요.",
    );
  };

  return (
    <Sheet
      open={open}
      onClose={close}
      title={isEdit ? "스티커 고치기" : "새 스티커"}
      error={error}
      footer={
        <SheetFormActions
          formId={formId}
          action={action}
          submitLabel={isEdit ? "저장" : "붙이기"}
          deleteAction={
            isEdit ? { message: "이 스티커를 뗄까요?", label: "떼기", onConfirm: del } : undefined
          }
        />
      }
    >
      <form id={formId} className={f.form} onSubmit={submit} noValidate>
        <div className={f.group} role="group" aria-labelledby={`${formId}-color`}>
          <span id={`${formId}-color`} className={f.groupLabel}>
            색
          </span>
          <div className={styles.swatches}>
            {STICKY_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                className={`${styles.swatch} ${styles[c.value]}`}
                aria-pressed={color === c.value}
                onClick={() => setColor(c.value)}
              >
                {color === c.value && <Icon name="check" size={16} />}
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <Field label="제목">
          <input
            value={title}
            enterKeyHint="next"
            placeholder="예: 살 것"
            onChange={(e) => setTitle(e.target.value)}
          />
        </Field>

        <Field label="내용" error={textError}>
          <textarea
            value={text}
            rows={4}
            placeholder="메모를 적어 주세요"
            onChange={(e) => {
              setText(e.target.value);
              if (textError) setTextError("");
            }}
          />
        </Field>
      </form>
    </Sheet>
  );
}
