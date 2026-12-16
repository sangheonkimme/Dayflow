import { useId, useState } from "react";
import { Icon } from "@/components/Icon";
import { Modal } from "@/components/Modal";
import {
  DELETE_FAILED,
  ModalActionError,
  ModalCloseButton,
  ModalEditActions,
  SAVE_FAILED,
  useModalAction,
  type ModalAction,
} from "@/components/ModalActions";
import { Button, Chip, Field, Segmented } from "@/components/ui";
import { isValidYmd, toLocalYmd } from "@/lib/date";
import { EVENT_CATEGORIES, EVENT_COLOR_PALETTE } from "@/lib/categories";
import { CAT_COLOR, parseEvent, fmtDate, fmtTime, eventTimeError, eventFormTimes } from "@/lib/event-parse";
import type { EventDraft, EventRepeat } from "@/types";
import form from "@/components/ModalForm.module.css";
import styles from "./EventModal.module.css";

// ============================================================
// EVENT MODAL — 빠른 일정(한 줄) · 일정 폼(추가·수정 공용)
// ============================================================
// - 색은 카테고리를 따라간다(캘린더 범례와 같게). 따로 고르지 않는다.
// - 알림(alarm)은 아직 보내는 기능이 없어 입력받지 않는다. 기존 일정에 저장된
//   값은 수정할 때 그대로 둔다(...draft).

export interface EventModalProps {
  onClose: () => void;
  /** id 가 있으면 수정, { date } 처럼 일부만 있으면 그 값으로 새 일정, 없으면 빠른 입력 */
  editing?: EventDraft;
  onDelete?: (event: EventDraft) => Promise<unknown>;
  onSave: (event: EventDraft) => Promise<unknown>;
}

const REPEAT_OPTIONS: ReadonlyArray<{ value: EventRepeat; label: string }> = [
  { value: "none", label: "안 함" },
  { value: "매일", label: "매일" },
  { value: "매주", label: "매주" },
  { value: "매월", label: "매월" },
];

const DEFAULT_COLOR = EVENT_COLOR_PALETTE[0];
const colorOf = (cat: string) => CAT_COLOR[cat] ?? DEFAULT_COLOR;

export function EventModal({ onClose, editing, onDelete, onSave }: EventModalProps) {
  // 빠른 입력에서 "자세히 입력"으로 넘어올 때 적던 내용을 들고 온다.
  const [draft, setDraft] = useState<EventDraft | null>(editing ?? null);
  // 폼에서 되돌아왔을 때 적던 한 줄이 남아 있게 한다.
  const [quickText, setQuickText] = useState("");
  const action = useModalAction(onClose);

  const backToQuick = () => {
    action.clearError();
    setDraft(null);
  };

  return (
    <Modal label="일정" onClose={action.close}>
      {draft ? (
        <EventForm
          action={action}
          draft={draft}
          onDelete={onDelete}
          onSave={onSave}
          onBack={editing ? undefined : backToQuick}
        />
      ) : (
        <EventQuick
          action={action}
          onSave={onSave}
          initialText={quickText}
          onDetailed={(next, text) => {
            action.clearError();
            setQuickText(text);
            setDraft(next);
          }}
        />
      )}
    </Modal>
  );
}

// ─────────────────────────────────────────────
// 일정 폼 — 추가 · 수정 공용
// ─────────────────────────────────────────────
function EventForm({
  action,
  draft,
  onDelete,
  onSave,
  onBack,
}: {
  action: ModalAction;
  draft: EventDraft;
  onDelete: EventModalProps["onDelete"];
  onSave: EventModalProps["onSave"];
  /** 빠른 입력에서 넘어왔을 때만 — 되돌아가는 버튼을 보인다. */
  onBack?: () => void;
}) {
  const formId = useId();
  const isExisting = draft.id != null;
  const [title, setTitle] = useState(draft.title ?? "");
  const [allDay, setAllDay] = useState(draft.allDay ?? false);
  const [cat, setCat] = useState(draft.cat ?? "업무");
  // toISOString 은 UTC 기준이라 KST 오전 9시 전엔 어제 날짜가 나옴 — 로컬 기준 사용
  const [date, setDate] = useState(draft.date ?? toLocalYmd(new Date()));
  const [repeat, setRepeat] = useState<EventRepeat>(draft.repeat ?? "none");
  // 기존 일정은 원래 값 유지 — 시간 없는 일정에 14:00 이 몰래 주입되면 안 됨.
  const [startTime, setStartTime] = useState(
    draft.startTime ?? (isExisting ? "" : "14:00"),
  );
  const [endTime, setEndTime] = useState(
    draft.endTime ?? (isExisting ? "" : "15:00"),
  );
  const [place, setPlace] = useState(draft.place ?? "");
  const [memo, setMemo] = useState(draft.memo ?? "");
  // 장소·메모는 적은 게 있을 때만 처음부터 펼친다.
  const [showMore, setShowMore] = useState(!!(draft.place || draft.memo));
  const [confirmDel, setConfirmDel] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const titleError = submitted && !title.trim() ? "제목을 적어 주세요." : "";
  const dateValid = isValidYmd(date);
  const timeError = eventTimeError(allDay, startTime, endTime);

  // 시작 시간을 바꾸면 끝 시간도 같은 길이만큼 따라 옮긴다.
  const changeStart = (next: string) => {
    if (startTime && endTime && next) {
      const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
      const end = Math.min(23 * 60 + 59, toMin(next) + (toMin(endTime) - toMin(startTime)));
      if (end > toMin(next)) {
        setEndTime(
          `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`,
        );
      }
    }
    setStartTime(next);
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (confirmDel || action.busy) return;
    setSubmitted(true);
    if (!title.trim() || !dateValid || timeError) return;
    const updated: EventDraft = {
      ...draft,
      title: title.trim(),
      cat,
      // 분류를 바꾸지 않은 기존 일정은 원래 색을 지킨다.
      color: cat === draft.cat && draft.color ? draft.color : colorOf(cat),
      allDay,
      date,
      repeat,
      // 종일이면 시간 무의미 — 잔존값이 "종일 · 14:00—15:00"로 새는 것 방지
      startTime: allDay || !startTime ? undefined : startTime,
      endTime: allDay || !startTime || !endTime ? undefined : endTime,
      place: place.trim() || undefined,
      memo: memo.trim() || undefined,
    };
    void action.run(() => onSave(updated), SAVE_FAILED);
  };

  const deleteEvent = isExisting && onDelete
    ? () => void action.run(() => onDelete(draft), DELETE_FAILED)
    : undefined;

  return (
    <>
      <div className="modal-head">
        <div>
          <h3>{isExisting ? "일정 수정" : "일정 추가"}</h3>
          <small>
            {isExisting
              ? "내용을 바꾸거나 삭제할 수 있어요"
              : "제목과 날짜만 적어도 저장돼요"}
          </small>
        </div>
        <ModalCloseButton action={action} />
      </div>

      <form id={formId} className={`modal-body ${form.form}`} onSubmit={save} noValidate>
        <fieldset className={form.fields} disabled={action.busy}>
          <Field label="제목" error={titleError}>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예: 팀 회의"
              maxLength={80}
              autoComplete="off"
              autoFocus
            />
          </Field>

          <div className={styles.when}>
            <Field label="날짜" className={styles.whenDate} error={submitted && !dateValid ? "올바른 날짜를 적어 주세요." : ""}>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            </Field>
            {!allDay && (
              <>
                <Field label="시작" error={timeError?.field === "start" ? timeError.message : ""}>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => changeStart(e.target.value)}
                  />
                </Field>
                <Field label="끝" error={timeError?.field === "end" ? timeError.message : ""}>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                  />
                </Field>
              </>
            )}
          </div>
          <label className={styles.allDay}>
            <input
              type="checkbox"
              checked={allDay}
              onChange={(e) => setAllDay(e.target.checked)}
            />
            하루 종일
          </label>

          <div className={form.group}>
            <span id={`${formId}-repeat`} className={form.cap}>
              반복
            </span>
            <Segmented
              aria-labelledby={`${formId}-repeat`}
              options={REPEAT_OPTIONS}
              value={repeat}
              onChange={setRepeat}
              block
            />
          </div>

          <div className={form.group}>
            <span id={`${formId}-cat`} className={form.cap}>
              분류
            </span>
            <div className={form.chipRow} role="group" aria-labelledby={`${formId}-cat`}>
              {EVENT_CATEGORIES.map((c) => (
                <Chip key={c} size="sm" selected={cat === c} onClick={() => setCat(c)}>
                  <span
                    className={styles.dot}
                    style={{ background: colorOf(c) }}
                    aria-hidden="true"
                  />
                  {c}
                </Chip>
              ))}
            </div>
          </div>

          {showMore ? (
            <>
              <Field label="장소">
                <input
                  value={place}
                  onChange={(e) => setPlace(e.target.value)}
                  placeholder="예: 회의실 A, Zoom"
                />
              </Field>
              <Field label="메모">
                <textarea
                  rows={2}
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                  placeholder="준비물이나 참고할 내용"
                />
              </Field>
            </>
          ) : (
            <button
              type="button"
              className={form.more}
              onClick={() => setShowMore(true)}
            >
              <Icon name="plus" size={14} /> 장소·메모 적기
            </button>
          )}
        </fieldset>
      </form>

      <ModalEditActions
        action={action}
        formId={formId}
        isExisting={isExisting}
        confirmDelete={confirmDel}
        setConfirmDelete={setConfirmDel}
        onDelete={deleteEvent}
        onBack={onBack}
      />
    </>
  );
}

// ─────────────────────────────────────────────
// 빠른 일정 — 한 줄로 적으면 해석해서 저장
// ─────────────────────────────────────────────
const QUICK_EXAMPLES = [
  { label: "내일 오후 3시 팀 스탠드업", desc: "내일 일정" },
  { label: "월요일 10시 디자인 리뷰", desc: "이번 주 월요일" },
  { label: "금요일 7시 저녁 약속", desc: "이번 주 금요일" },
];

function EventQuick({
  action,
  onSave,
  onDetailed,
  initialText,
}: {
  action: ModalAction;
  onSave: EventModalProps["onSave"];
  /** 자세히 입력 — 지금까지 해석한 내용과 적던 한 줄을 넘긴다. */
  onDetailed: (draft: EventDraft, text: string) => void;
  initialText?: string;
}) {
  const [val, setVal] = useState(initialText ?? "");
  const parsed = val.trim() ? parseEvent(val) : null;
  // 색을 고르는 단계가 없으므로 카테고리 범례 색으로 자동 지정
  const parsedColor = parsed ? (CAT_COLOR[parsed.cat] ?? DEFAULT_COLOR) : DEFAULT_COLOR;

  const toDraft = (): EventDraft | null => {
    if (!parsed) return null;
    const { startTime } = eventFormTimes(parsed);
    return {
      title: parsed.title,
      date: parsed.error ? "" : toLocalYmd(parsed.date),
      startTime: parsed.allDay ? undefined : startTime,
      allDay: parsed.allDay || undefined,
      repeat: parsed.repeat !== "none" ? parsed.repeat : undefined,
      cat: parsed.cat,
      color: parsedColor,
    };
  };

  const save = () => {
    if (parsed?.error) return;
    const draft = toDraft();
    if (!draft) return;
    void action.run(() => onSave(draft), SAVE_FAILED);
  };

  // 자세히 입력 — 끝 시간은 시작 1시간 뒤로 잡아 준다.
  const openForm = () => {
    const draft = toDraft();
    if (!draft) return onDetailed({ title: val.trim() }, val);
    onDetailed({ ...draft, endTime: parsed ? eventFormTimes(parsed).endTime : undefined }, val);
  };

  return (
    <>
      <div className="modal-head">
        <div>
          <h3>빠른 일정</h3>
          <small>한 줄로 적으면 날짜와 시간을 알아서 채워요</small>
        </div>
        <ModalCloseButton action={action} />
      </div>
      <div className="modal-body" style={{ gap: 16 }}>
        <input
          className="big-input"
          value={val}
          onChange={(e) => setVal(e.target.value)}
          placeholder="예: 내일 오후 3시 팀 미팅"
          aria-label="일정 한 줄 입력"
          autoFocus
          disabled={action.busy}
          onKeyDown={(e) => {
            // 한글 조합 중 Enter(isComposing)는 무시 — 조합 확정 키로 저장되는 사고 방지
            if (e.key === "Enter" && !e.nativeEvent.isComposing && val.trim()) save();
          }}
        />

        {parsed && !parsed.error && (
          <div className="parsed-preview" aria-live="polite">
            <span
              className={styles.previewBar}
              style={{ background: parsedColor }}
              aria-hidden="true"
            />
            <div style={{ flex: 1 }}>
              <div className={styles.previewTitle}>{parsed.title}</div>
              <div className={styles.previewMeta}>
                {fmtDate(parsed.date)} ·{" "}
                {parsed.allDay ? "종일" : fmtTime(parsed.hour, parsed.min)}
                {parsed.repeat !== "none" ? ` · ${parsed.repeat} 반복` : ""}
              </div>
            </div>
            <span className="parsed-chip">{parsed.cat}</span>
          </div>
        )}

        <div>
          <div className="qs-label" id="evt-quick-examples">
            이렇게 적어보세요
          </div>
          <div className="nl-examples" role="group" aria-labelledby="evt-quick-examples">
            {QUICK_EXAMPLES.map((e) => (
              <button
                key={e.label}
                type="button"
                className={`nl-example ${styles.exampleBtn}`}
                onClick={() => setVal(e.label)}
                disabled={action.busy}
              >
                <b>{e.label}</b>
                <span>{e.desc}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="quick-tip">
          <code>매주 화요일 9시</code> · <code>5/15 종일</code> ·{" "}
          <code>오전 11시 30분</code>
        </div>
      </div>
      <ModalActionError message={action.error || parsed?.error || ""} />
      <div className="modal-foot">
        <Button variant="ghost" onClick={openForm} disabled={action.busy}>
          자세히 입력
        </Button>
        <div className={form.spacer} />
        <Button variant="primary" onClick={save} disabled={!parsed || !!parsed.error || action.busy}>
          {action.busy ? "저장 중…" : "저장"}
        </Button>
      </div>
    </>
  );
}
