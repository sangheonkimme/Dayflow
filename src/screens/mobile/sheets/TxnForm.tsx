"use client";
import { useState, type FormEvent } from "react";
import { Amount, Chip, Field, Segmented } from "@/components/ui";
import { toLocalYmd } from "@/lib/date";
import { catsFor, nowHm } from "@/screens/mobile/shared/quickTxn";
import type { TxnDraft, TxnType } from "@/types";
import f from "./forms.module.css";

// 거래 자세히 입력 / 수정 폼. 버튼은 시트 하단 줄에 있고 <button form={id}> 로 제출한다.
// 저장 모양은 PC TxnModal(TxnEdit) 과 같다: 지출은 음수 amount, label · note · date · time · cat.

const TYPE_OPTIONS = [
  { value: "out", label: "지출" },
  { value: "in", label: "수입" },
] as const;

const digits = (v: string) => v.replace(/[^\d]/g, "").replace(/^0+(?=\d)/, "");
const withCommas = (v: string) => (v ? Number(v).toLocaleString("ko-KR") : "");

export interface TxnFormProps {
  /** <form id> — 하단 저장 버튼의 form 속성과 맞춘다 */
  id: string;
  /** 처음 값. 수정이면 기존 거래, 새 기록이면 빠른 기록에서 넘어온 값 */
  initial: TxnDraft;
  /** 검증을 통과한 값으로 호출된다. id 등 initial 의 나머지 필드는 호출부가 합친다. */
  onSubmit: (draft: TxnDraft) => void;
}

export function TxnForm({ id, initial, onSubmit }: TxnFormProps) {
  const [type, setType] = useState<TxnType>(initial.type === "in" ? "in" : "out");
  const [amount, setAmount] = useState(
    initial.amount ? String(Math.abs(initial.amount)) : "",
  );
  const [date, setDate] = useState(initial.date ?? toLocalYmd(new Date()));
  const [time, setTime] = useState(
    initial.time ?? (initial.id == null ? nowHm() : ""),
  );
  const [cat, setCat] = useState(initial.cat ?? (type === "in" ? "월급" : "식비"));
  const [label, setLabel] = useState(initial.label ?? "");
  const [note, setNote] = useState(initial.note ?? initial.memo ?? "");
  const [amountError, setAmountError] = useState("");
  const [dateError, setDateError] = useState("");

  const base = catsFor(type);
  // 예전 분류(외식·급여 등)로 저장된 거래도 분류를 잃지 않게 목록 앞에 붙인다.
  const cats = base.includes(cat) ? base : [cat, ...base];
  const numeric = Number(amount) || 0;

  const changeType = (next: TxnType) => {
    setType(next);
    if (!catsFor(next).includes(cat)) setCat(next === "in" ? "월급" : "식비");
  };

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const badAmount = numeric <= 0;
    const badDate = !/^\d{4}-\d{2}-\d{2}$/.test(date);
    setAmountError(badAmount ? "금액을 적어 주세요" : "");
    setDateError(badDate ? "날짜를 골라 주세요" : "");
    if (badAmount || badDate) return;
    onSubmit({
      type,
      amount: type === "out" ? -numeric : numeric,
      cat,
      label: label.trim() || cat,
      note: note.trim() || undefined,
      date,
      time: time || undefined,
    });
  };

  return (
    <form id={id} className={f.form} onSubmit={submit} noValidate>
      <Segmented
        aria-label="유형"
        block
        size="lg"
        value={type}
        onChange={changeType}
        options={TYPE_OPTIONS}
      />

      <Field
        label="금액"
        error={amountError}
        hint={numeric > 0 ? <Amount value={numeric} type={type} /> : undefined}
        trailing="원"
      >
        <input
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="next"
          placeholder="0"
          value={withCommas(amount)}
          onChange={(e) => {
            setAmount(digits(e.target.value));
            if (amountError) setAmountError("");
          }}
        />
      </Field>

      <div className={f.row2}>
        <Field label="날짜" error={dateError}>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="시간">
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
      </div>

      <div className={f.group} role="group" aria-labelledby={`${id}-cat`}>
        <span id={`${id}-cat`} className={f.groupLabel}>
          분류
        </span>
        <div className={f.chips}>
          {cats.map((c) => (
            <Chip key={c} selected={cat === c} onClick={() => setCat(c)}>
              {c}
            </Chip>
          ))}
        </div>
      </div>

      <Field label="내용" hint="비워 두면 분류 이름으로 저장해요">
        <input
          value={label}
          enterKeyHint="next"
          placeholder={type === "in" ? "예: 12월 월급" : "예: 김밥천국 점심"}
          onChange={(e) => setLabel(e.target.value)}
        />
      </Field>

      <Field label="메모">
        <textarea
          value={note}
          rows={2}
          placeholder="부가 설명 (선택)"
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
    </form>
  );
}
