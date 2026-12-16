"use client";
import { useId, useState, type FormEvent } from "react";
import { Button, Chip, Field, Segmented } from "@/components/ui";
import { useEvents } from "@/data/events";
import { EVENT_CATEGORIES } from "@/lib/categories";
import { isValidYmd, toLocalYmd } from "@/lib/date";
import { CAT_COLOR, eventTimeError, eventFormTimes, fmtDate, fmtTime, parseEvent } from "@/lib/event-parse";
import { Sheet } from "@/screens/mobile/sheets/Sheet";
import { SheetFormActions } from "@/screens/mobile/sheets/SheetFormActions";
import { moveEventEnd } from "@/screens/mobile/sheets/eventTime";
import { DELETE_FAILED, SAVE_FAILED, useSheetAction } from "@/screens/mobile/sheets/useSheetAction";
import type { CalendarEvent, EventRepeat } from "@/types";
import f from "./forms.module.css";

// 일정 추가·수정 시트. 저장 → useEvents().upsert (PC EventModal EventEdit 과 같은 모양),
// 삭제 → remove(id). 새 일정은 id 를 넘기지 않는다(데이터 소스가 발급).

const TIME_OPTIONS = [
  { value: "time", label: "시간 지정" },
  { value: "allDay", label: "종일" },
] as const;

const REPEAT_OPTIONS: ReadonlyArray<{ value: EventRepeat; label: string }> = [
  { value: "none", label: "안 함" },
  { value: "매일", label: "매일" },
  { value: "매주", label: "매주" },
  { value: "매월", label: "매월" },
];

export interface AddEventSheetProps {
  open: boolean;
  onClose: () => void;
  /** 있으면 수정 모드 */
  editing?: CalendarEvent;
  /** 새 일정의 날짜 (캘린더에서 고른 날). 없으면 오늘 */
  initialDate?: string;
  onSavedDate?: (date: string) => void;
}

export function AddEventSheet({
  open, onClose, editing, initialDate, onSavedDate,
}: AddEventSheetProps) {
  const { upsert, remove } = useEvents();
  const action = useSheetAction(onClose);
  const { error, run, runDelete, close } = action;
  const formId = useId();
  const isEdit = editing != null;

  const [quick, setQuick] = useState("");
  const [title, setTitle] = useState(editing?.title ?? "");
  const [date, setDate] = useState(editing?.date ?? initialDate ?? toLocalYmd(new Date()));
  const [allDay, setAllDay] = useState(editing?.allDay ?? false);
  const [start, setStart] = useState(editing ? (editing.startTime ?? "") : "10:00");
  const [end, setEnd] = useState(editing ? (editing.endTime ?? "") : "11:00");
  const [cat, setCat] = useState(editing?.cat ?? "업무");
  const [repeat, setRepeat] = useState<EventRepeat>(editing?.repeat ?? "none");
  const [place, setPlace] = useState(editing?.place ?? "");
  const [memo, setMemo] = useState(editing?.memo ?? "");

  const [titleError, setTitleError] = useState("");
  const [dateError, setDateError] = useState("");
  const [timeError, setTimeError] = useState<ReturnType<typeof eventTimeError>>(null);

  // 예전 분류로 저장된 일정도 분류를 잃지 않게 목록 앞에 붙인다.
  const cats = EVENT_CATEGORIES.includes(cat) ? EVENT_CATEGORIES : [cat, ...EVENT_CATEGORIES];

  // 빠른 입력 — PC EventModal 과 같은 자연어 파서로 아래 칸을 채운다.
  const parsed = quick.trim() ? parseEvent(quick) : null;
  const applyQuick = () => {
    if (!parsed || parsed.error) return;
    setTitle(parsed.title);
    setDate(toLocalYmd(parsed.date));
    setAllDay(parsed.allDay);
    const times = eventFormTimes(parsed);
    setStart(times.startTime);
    setEnd(times.endTime);
    setCat(parsed.cat);
    setRepeat(parsed.repeat);
    setQuick("");
    setTitleError("");
    setDateError("");
    setTimeError(null);
  };

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const t = title.trim();
    const badDate = !isValidYmd(date);
    const invalidTime = eventTimeError(allDay, start, end);
    setTitleError(t ? "" : "제목을 적어 주세요");
    setDateError(badDate ? "날짜를 골라 주세요" : "");
    setTimeError(invalidTime);
    if (!t || badDate || invalidTime) return;
    // 분류를 바꾸지 않았으면 원래 색을 지킨다.
    const color =
      editing?.color && editing.cat === cat ? editing.color : CAT_COLOR[cat] ?? editing?.color;
    void run(
      () =>
        upsert({
          ...editing,
          title: t,
          date,
          allDay,
          // 종일이면 시간 무의미 — 남은 값이 저장되지 않게 비운다.
          startTime: allDay || !start ? undefined : start,
          endTime: allDay || !start || !end ? undefined : end,
          cat,
          color,
          repeat,
          place: place.trim() || undefined,
          memo: memo.trim() || undefined,
        }),
      isEdit ? "일정을 저장했어요" : "일정을 추가했어요",
      SAVE_FAILED,
      () => onSavedDate?.(date),
    );
  };

  const del = () => {
    if (!editing) return;
    void runDelete(
      () => remove(editing.id),
      "일정을 삭제했어요",
      DELETE_FAILED,
    );
  };

  return (
    <Sheet
      open={open}
      onClose={close}
      title={isEdit ? "일정 수정" : "새 일정"}
      error={error}
      footer={
        <SheetFormActions
          formId={formId}
          action={action}
          submitLabel={isEdit ? "저장" : "일정 추가"}
          deleteAction={isEdit ? { message: "이 일정을 삭제할까요?", onConfirm: del } : undefined}
        />
      }
    >
      <form id={formId} className={f.form} onSubmit={submit} noValidate>
        {!isEdit && (
          <div className={f.group}>
            <div className={f.inline}>
              <Field label="빠르게 적기" error={parsed?.error}>
                <input
                  value={quick}
                  autoComplete="off"
                  enterKeyHint="done"
                  placeholder="내일 오후 3시 팀 미팅"
                  onChange={(e) => setQuick(e.target.value)}
                  onKeyDown={(e) => {
                    // 한글 조합 중 Enter 는 무시 — 조합 확정 키 오작동 방지
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      applyQuick();
                    }
                  }}
                />
              </Field>
              <Button size="md" onClick={applyQuick} disabled={!parsed || !!parsed.error}>
                채우기
              </Button>
            </div>
            <p className={f.hint} aria-live="polite">
              {parsed && !parsed.error
                ? `${parsed.title || "제목 없음"} · ${fmtDate(parsed.date)} · ${
                    parsed.allDay ? "종일" : fmtTime(parsed.hour, parsed.min)
                  } · ${parsed.cat}`
                : !parsed && "한 줄로 적으면 아래 칸을 채워 드려요"}
            </p>
          </div>
        )}

        <Field label="제목" error={titleError}>
          <input
            value={title}
            enterKeyHint="next"
            placeholder="무슨 일정인가요?"
            onChange={(e) => {
              setTitle(e.target.value);
              if (titleError) setTitleError("");
            }}
          />
        </Field>

        <Field label="날짜" error={dateError}>
          <input
            type="date"
            value={date}
            required
            onChange={(e) => {
              setDate(e.target.value);
              if (dateError) setDateError("");
            }}
          />
        </Field>

        <Segmented
          size="lg"
          aria-label="시간"
          block
          value={allDay ? "allDay" : "time"}
          onChange={(v) => {
            setAllDay(v === "allDay");
            setTimeError(null);
          }}
          options={TIME_OPTIONS}
        />

        {!allDay && (
          <div className={f.row2}>
            <Field label="시작" error={timeError?.field === "start" ? timeError.message : undefined}>
              <input
                type="time"
                value={start}
                onChange={(e) => {
                  const nextStart = e.target.value;
                  setEnd(moveEventEnd(start, end, nextStart));
                  setStart(nextStart);
                  setTimeError(null);
                }}
              />
            </Field>
            <Field label="끝" error={timeError?.field === "end" ? timeError.message : undefined}>
              <input
                type="time"
                value={end}
                onChange={(e) => {
                  setEnd(e.target.value);
                  setTimeError(null);
                }}
              />
            </Field>
          </div>
        )}

        <div className={f.group} role="group" aria-labelledby={`${formId}-cat`}>
          <span id={`${formId}-cat`} className={f.groupLabel}>
            분류
          </span>
          <div className={f.chips}>
            {cats.map((c) => (
              <Chip key={c} selected={cat === c} onClick={() => setCat(c)}>
                <span
                  className={f.dot}
                  style={{ background: CAT_COLOR[c] ?? "var(--sunken)" }}
                  aria-hidden="true"
                />
                {c}
              </Chip>
            ))}
          </div>
        </div>

        <div className={f.group}>
          <span id={`${formId}-repeat`} className={f.groupLabel}>
            반복
          </span>
          <Segmented
            size="lg"
            aria-labelledby={`${formId}-repeat`}
            block
            value={repeat}
            onChange={setRepeat}
            options={REPEAT_OPTIONS}
          />
        </div>

        <Field label="장소">
          <input
            value={place}
            enterKeyHint="next"
            placeholder="예: 회의실 A · 온라인"
            onChange={(e) => setPlace(e.target.value)}
          />
        </Field>

        <Field label="메모">
          <textarea
            value={memo}
            rows={2}
            placeholder="준비물, 링크 등 (선택)"
            onChange={(e) => setMemo(e.target.value)}
          />
        </Field>
      </form>
    </Sheet>
  );
}
