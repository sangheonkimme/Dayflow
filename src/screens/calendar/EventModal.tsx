import { useState } from "react";
import { Icon } from "@/components/Icon";
import { Modal } from "@/components/Modal";
import { Chip } from "@/components/ui";
import { DOW, toLocalYmd } from "@/lib/date";
import { EVENT_CATEGORIES, EVENT_COLOR_PALETTE } from "@/lib/categories";
import { CAT_COLOR, parseEvent, fmtDate, fmtTime } from "@/lib/event-parse";
import type { EventDraft, EventRepeat } from "@/types";
import styles from "./EventModal.module.css";

// ============================================================
// EVENT MODAL — 빠른 일정 · 단계별 입력 · 수정
// ============================================================
// 알림(alarm)은 아직 보내는 기능이 없어 입력받지 않는다. 기존 일정에 저장된
// 값은 수정할 때 그대로 둔다(...editing).

export interface EventModalProps {
  onClose: () => void;
  /** id 가 있으면 수정, { date } 처럼 일부만 있으면 그 값으로 새 일정, 없으면 빠른 입력 */
  editing?: EventDraft;
  onDelete?: (event: EventDraft) => void;
  onSave?: (event: EventDraft) => void;
}

type Mode = "edit" | "quick" | "detailed";

const REPEAT_OPTIONS: ReadonlyArray<{ value: EventRepeat; label: string }> = [
  { value: "none", label: "반복 안 함" },
  { value: "매일", label: "매일" },
  { value: "매주", label: "매주" },
  { value: "매월", label: "매월" },
];

/** EVENT_COLOR_PALETTE 순서와 같은 이름 (색 버튼의 읽기용 이름) */
const COLOR_NAMES = ["주황", "분홍", "하늘", "초록", "노랑", "보라", "먹색"];
const DEFAULT_COLOR = EVENT_COLOR_PALETTE[0];

export function EventModal({ onClose, editing, onDelete, onSave }: EventModalProps) {
  const [mode, setMode] = useState<Mode>(editing ? "edit" : "quick");
  return (
    <Modal open={true} onClose={onClose}>
      {mode === "edit" && editing && (
        <EventEdit
          onClose={onClose}
          editing={editing}
          onDelete={onDelete}
          onSave={onSave}
        />
      )}
      {mode === "quick" && (
        <EventQuick
          onClose={onClose}
          onSave={onSave}
          onDetailed={() => setMode("detailed")}
        />
      )}
      {mode === "detailed" && (
        <EventDetailed
          onClose={onClose}
          onSave={onSave}
          onBack={() => setMode("quick")}
        />
      )}
    </Modal>
  );
}

function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      className="icon-btn"
      style={{ width: 32, height: 32 }}
      onClick={onClose}
      aria-label="닫기"
    >
      <Icon name="x" size={16} />
    </button>
  );
}

function ColorPicker({
  value,
  onChange,
  labelledBy,
}: {
  value: string;
  onChange: (color: string) => void;
  labelledBy: string;
}) {
  return (
    <div className="color-chip-row" role="group" aria-labelledby={labelledBy}>
      {EVENT_COLOR_PALETTE.map((c, i) => (
        <button
          key={c}
          type="button"
          className={`color-chip ${styles.colorChip}${value === c ? " on" : ""}`}
          style={{ background: c }}
          aria-label={COLOR_NAMES[i] ?? `색 ${i + 1}`}
          aria-pressed={value === c}
          onClick={() => onChange(c)}
        />
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────
// 수정 · 날짜를 고른 새 일정
// ─────────────────────────────────────────────
function EventEdit({
  onClose,
  editing,
  onDelete,
  onSave,
}: {
  onClose: () => void;
  editing: EventDraft;
  onDelete?: (event: EventDraft) => void;
  onSave?: (event: EventDraft) => void;
}) {
  const isExisting = editing.id != null;
  const [title, setTitle] = useState(editing.title ?? "");
  const [allDay, setAllDay] = useState(editing.allDay ?? false);
  const [cat, setCat] = useState(editing.cat ?? "업무");
  const [color, setColor] = useState(editing.color ?? DEFAULT_COLOR);
  // toISOString 은 UTC 기준이라 KST 오전 9시 전엔 어제 날짜가 나옴 — 로컬 기준 사용
  const [date, setDate] = useState(editing.date ?? toLocalYmd(new Date()));
  const [repeat, setRepeat] = useState<EventRepeat>(editing.repeat ?? "none");
  // 기존 일정은 원래 값 유지 — 시간 없는 일정에 14:00 이 몰래 주입되면 안 됨.
  const [startTime, setStartTime] = useState(
    isExisting ? (editing.startTime ?? "") : (editing.startTime ?? "14:00"),
  );
  const [endTime, setEndTime] = useState(
    isExisting ? (editing.endTime ?? "") : (editing.endTime ?? "15:00"),
  );
  const [place, setPlace] = useState(editing.place ?? "");
  const [memo, setMemo] = useState(editing.memo ?? "");
  const [confirmDel, setConfirmDel] = useState(false);

  const canSave = title.trim().length > 0;
  const timeInvalid = !allDay && !!startTime && !!endTime && endTime < startTime;

  const save = () => {
    if (!canSave || timeInvalid) return;
    onSave?.({
      ...editing,
      title: title.trim(),
      cat,
      color,
      allDay,
      date,
      repeat,
      // 종일이면 시간 무의미 — 잔존값이 "종일 · 14:00—15:00"로 새는 것 방지
      startTime: allDay || !startTime ? undefined : startTime,
      endTime: allDay || !startTime || !endTime ? undefined : endTime,
      place: place.trim() || undefined,
      memo: memo.trim() || undefined,
    });
    onClose();
  };

  return (
    <>
      <div className="modal-head">
        <div>
          <h3>{isExisting ? "일정 수정" : "일정 추가"}</h3>
          <small>
            {isExisting
              ? "일정의 정보를 변경하거나 삭제할 수 있어요"
              : "선택한 날짜로 새 일정을 만들어요"}
          </small>
        </div>
        <CloseButton onClose={onClose} />
      </div>
      <div
        className="modal-body"
        style={{ gap: 14, maxHeight: "70vh", overflowY: "auto" }}
      >
        <div className="field">
          <label htmlFor="evt-title">제목</label>
          <input
            id="evt-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            autoFocus
          />
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="evt-date">날짜</label>
            <input
              id="evt-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="evt-repeat">반복</label>
            <select
              id="evt-repeat"
              value={repeat}
              onChange={(e) => setRepeat(e.target.value as EventRepeat)}
            >
              {REPEAT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <div className={styles.timeHead}>
            <span className="field-cap">시간</span>
            <label className={styles.allDay}>
              <input
                type="checkbox"
                checked={allDay}
                onChange={(e) => setAllDay(e.target.checked)}
              />
              종일
            </label>
          </div>
          {!allDay && (
            <div className="field-row">
              <input
                type="time"
                aria-label="시작 시간"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
              <input
                type="time"
                aria-label="종료 시간"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </div>
          )}
          {timeInvalid && (
            <small className={styles.error} role="alert">
              종료 시간이 시작 시간보다 빨라요
            </small>
          )}
        </div>

        <div className="field">
          <span className="field-cap" id="evt-cat-label">
            카테고리
          </span>
          <div className={styles.chipRow} role="group" aria-labelledby="evt-cat-label">
            {EVENT_CATEGORIES.map((c) => (
              <Chip key={c} size="sm" selected={cat === c} onClick={() => setCat(c)}>
                {c}
              </Chip>
            ))}
          </div>
        </div>

        <div className="field">
          <span className="field-cap" id="evt-color-label">
            색상
          </span>
          <ColorPicker value={color} onChange={setColor} labelledBy="evt-color-label" />
        </div>

        <div className="field">
          <label htmlFor="evt-place">장소</label>
          <input
            id="evt-place"
            value={place}
            onChange={(e) => setPlace(e.target.value)}
            placeholder="예: 회의실 A / Zoom"
          />
        </div>

        <div className="field">
          <label htmlFor="evt-memo">메모</label>
          <textarea
            id="evt-memo"
            rows={2}
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            placeholder="자료 / 준비물 / 참고사항"
          />
        </div>
      </div>
      <div className="modal-foot edit">
        {confirmDel ? (
          <>
            <span className="del-confirm-label">정말 삭제할까요?</span>
            <button type="button" className="timer-btn" onClick={() => setConfirmDel(false)}>
              아니요
            </button>
            <button
              type="button"
              className="timer-btn danger"
              onClick={() => {
                onDelete?.(editing);
                onClose();
              }}
            >
              삭제
            </button>
          </>
        ) : (
          <>
            {isExisting && (
              <button
                type="button"
                className="timer-btn ghost-danger"
                onClick={() => setConfirmDel(true)}
              >
                <Icon name="trash" size={14} /> 삭제
              </button>
            )}
            <div style={{ flex: 1 }} />
            <button type="button" className="timer-btn" onClick={onClose}>
              취소
            </button>
            <button
              type="button"
              className="timer-btn primary"
              disabled={!canSave || timeInvalid}
              onClick={save}
            >
              저장
            </button>
          </>
        )}
      </div>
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
  onClose,
  onSave,
  onDetailed,
}: {
  onClose: () => void;
  onSave?: (event: EventDraft) => void;
  onDetailed: () => void;
}) {
  const [val, setVal] = useState("");
  const parsed = val.trim() ? parseEvent(val) : null;
  // 색을 고르는 단계가 없으므로 카테고리 범례 색으로 자동 지정
  const parsedColor = parsed ? (CAT_COLOR[parsed.cat] ?? DEFAULT_COLOR) : DEFAULT_COLOR;

  const save = () => {
    if (!parsed) return;
    const startTime = `${String(parsed.hour).padStart(2, "0")}:${String(parsed.min).padStart(2, "0")}`;
    onSave?.({
      title: parsed.title,
      date: toLocalYmd(parsed.date),
      startTime: parsed.allDay ? undefined : startTime,
      allDay: parsed.allDay || undefined,
      repeat: parsed.repeat !== "none" ? parsed.repeat : undefined,
      cat: parsed.cat,
      color: parsedColor,
    });
    onClose();
  };

  return (
    <>
      <div className="modal-head">
        <div>
          <h3>빠른 일정</h3>
          <small>자연스럽게 적으면 자동으로 만들어드려요</small>
        </div>
        <CloseButton onClose={onClose} />
      </div>
      <div className="modal-body" style={{ gap: 16 }}>
        <input
          className="big-input"
          value={val}
          onChange={(e) => setVal(e.target.value)}
          placeholder="예: 내일 오후 3시 팀 미팅"
          aria-label="일정 한 줄 입력"
          autoFocus
          onKeyDown={(e) => {
            // 한글 조합 중 Enter(isComposing)는 무시 — 조합 확정 키로 저장되는 사고 방지
            if (e.key === "Enter" && !e.nativeEvent.isComposing && val.trim()) save();
          }}
        />

        {parsed && (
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
      <div className="modal-foot">
        <button type="button" className="timer-btn" onClick={onDetailed}>
          단계별로 입력
        </button>
        <button
          type="button"
          className="timer-btn primary"
          onClick={save}
          disabled={!parsed}
        >
          저장 (Enter)
        </button>
      </div>
    </>
  );
}

// ─────────────────────────────────────────────
// 단계별 입력 — 제목·날짜·시간 → 분류·색·장소 → 메모·반복
// ─────────────────────────────────────────────
const DURATIONS = [
  { label: "30분", min: 30 },
  { label: "1시간", min: 60 },
  { label: "1.5시간", min: 90 },
  { label: "2시간", min: 120 },
];

const hm = (totalMin: number) =>
  `${String(Math.floor(totalMin / 60)).padStart(2, "0")}:${String(totalMin % 60).padStart(2, "0")}`;

function EventDetailed({
  onClose,
  onSave,
  onBack,
}: {
  onClose: () => void;
  onSave?: (event: EventDraft) => void;
  onBack: () => void;
}) {
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState("");
  const [dateIdx, setDateIdx] = useState(1);
  const [durationMin, setDurationMin] = useState(60);
  const [startHour, setStartHour] = useState(15);
  const [cat, setCat] = useState("");
  const [color, setColor] = useState(DEFAULT_COLOR);
  const [place, setPlace] = useState("");
  const [memo, setMemo] = useState("");
  const [repeat, setRepeat] = useState<EventRepeat>("none");
  const today = new Date();
  const dates = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    return {
      date: d,
      day: i === 0 ? "오늘" : i === 1 ? "내일" : DOW[d.getDay()],
      label: `${d.getMonth() + 1}/${d.getDate()}`,
    };
  });
  const durationLabel = DURATIONS.find((d) => d.min === durationMin)?.label ?? "";

  const save = () => {
    if (!title.trim()) return;
    const startMin = startHour * 60;
    // 자정을 넘기지 않게 23:59 에서 자른다
    const endMin = Math.min(23 * 60 + 59, startMin + durationMin);
    onSave?.({
      title: title.trim(),
      date: toLocalYmd(dates[dateIdx].date),
      startTime: hm(startMin),
      endTime: hm(endMin),
      cat: cat || "개인",
      color,
      place: place.trim() || undefined,
      memo: memo.trim() || undefined,
      repeat: repeat !== "none" ? repeat : undefined,
    });
    onClose();
  };

  const next = () => {
    if (step === 0 && !title.trim()) return;
    setStep((s) => Math.min(s + 1, 2));
  };
  const back = () => (step === 0 ? onBack() : setStep((s) => s - 1));

  return (
    <>
      <div className="modal-head">
        <div>
          <h3>일정 추가</h3>
          <small>
            {step + 1} / 3 단계 ·{" "}
            {step === 0 ? "언제 할까요?" : step === 1 ? "카테고리 / 색상" : "추가 옵션"}
          </small>
        </div>
        <CloseButton onClose={onClose} />
      </div>
      <div className="step-progress" aria-hidden="true">
        <div className={"step-pill " + (step >= 0 ? "active" : "")} />
        <div className={"step-pill " + (step >= 1 ? "active" : "")} />
        <div className={"step-pill " + (step >= 2 ? "active" : "")} />
      </div>

      {step === 0 && (
        <div className="step-content" style={{ paddingBottom: 20 }}>
          <div className="field" style={{ marginBottom: 16 }}>
            <label htmlFor="evt-s-title">제목</label>
            <input
              id="evt-s-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예: 팀 스탠드업"
              autoFocus
            />
          </div>
          <div className="step-num-label" id="evt-s-date-label" style={{ marginBottom: 8 }}>
            날짜
          </div>
          <div className="time-chips" role="group" aria-labelledby="evt-s-date-label">
            {dates.map((d, i) => (
              <button
                key={d.label}
                type="button"
                className={`time-chip ${styles.timeChip}${dateIdx === i ? " on" : ""}`}
                aria-pressed={dateIdx === i}
                onClick={() => setDateIdx(i)}
              >
                <span className="tc-day">{d.day}</span>
                <span className="tc-date">{d.label}</span>
              </button>
            ))}
          </div>
          <div className={styles.startRow}>
            <label className="step-num-label" htmlFor="evt-s-start">
              시작
            </label>
            <span className={styles.startValue}>{fmtTime(startHour, 0)}</span>
          </div>
          <input
            id="evt-s-start"
            type="range"
            min="0"
            max="23"
            value={startHour}
            aria-valuetext={fmtTime(startHour, 0)}
            onChange={(e) => setStartHour(parseInt(e.target.value, 10))}
            className={styles.range}
          />
          <div className="step-num-label" id="evt-s-dur-label" style={{ marginTop: 12, marginBottom: 6 }}>
            지속 시간
          </div>
          <div className="duration-row" role="group" aria-labelledby="evt-s-dur-label">
            {DURATIONS.map((d) => (
              <button
                key={d.min}
                type="button"
                className={durationMin === d.min ? "on" : ""}
                aria-pressed={durationMin === d.min}
                onClick={() => setDurationMin(d.min)}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="step-content" style={{ paddingBottom: 20 }}>
          <div className="step-num-label" id="evt-s-cat-label" style={{ marginBottom: 12 }}>
            카테고리
          </div>
          <div className="cat-grid" role="group" aria-labelledby="evt-s-cat-label">
            {EVENT_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                className={"cat-tile" + (cat === c ? " on" : "")}
                aria-pressed={cat === c}
                onClick={() => setCat(c)}
              >
                {c}
              </button>
            ))}
          </div>
          <div className="step-num-label" id="evt-s-color-label" style={{ marginTop: 18, marginBottom: 8 }}>
            색상
          </div>
          <ColorPicker value={color} onChange={setColor} labelledBy="evt-s-color-label" />
          <div className="field" style={{ marginTop: 18 }}>
            <label htmlFor="evt-s-place">장소</label>
            <input
              id="evt-s-place"
              value={place}
              onChange={(e) => setPlace(e.target.value)}
              placeholder="예: 회의실 A / Zoom"
            />
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="step-content" style={{ paddingBottom: 20 }}>
          <div className="field">
            <label htmlFor="evt-s-memo">메모</label>
            <textarea
              id="evt-s-memo"
              rows={3}
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="자료 / 준비물 / 참고사항"
            />
          </div>
          <div className="field" style={{ marginTop: 14 }}>
            <label htmlFor="evt-s-repeat">반복</label>
            <select
              id="evt-s-repeat"
              value={repeat}
              onChange={(e) => setRepeat(e.target.value as EventRepeat)}
            >
              {REPEAT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div className="step-summary">
            <div className="ss-row">
              <span>제목</span>
              <b>{title || "—"}</b>
            </div>
            <div className="ss-row">
              <span>일시</span>
              <b>
                {dates[dateIdx].label} · {fmtTime(startHour, 0)} ({durationLabel})
              </b>
            </div>
            <div className="ss-row">
              <span>분류</span>
              <b>{cat || "개인"}</b>
            </div>
          </div>
        </div>
      )}

      <div className="modal-foot">
        <button type="button" className="timer-btn" onClick={back}>
          {step === 0 ? "빠른 입력으로" : "이전"}
        </button>
        {step < 2 ? (
          <button
            type="button"
            className="timer-btn primary"
            onClick={next}
            disabled={step === 0 && !title.trim()}
          >
            다음
          </button>
        ) : (
          <button type="button" className="timer-btn primary" onClick={save}>
            저장
          </button>
        )}
      </div>
    </>
  );
}
