"use client";
import { TxnTypeSelector } from "@/components/TxnTypeSelector";
import { Amount, Chip, Field } from "@/components/ui";
import { useTxnForm } from "@/hooks/useTxnForm";
import type { TxnDraft } from "@/types";
import f from "./forms.module.css";

export interface TxnFormProps {
  /** <form id> — 하단 저장 버튼의 form 속성과 맞춘다 */
  id: string;
  /** 처음 값. 수정이면 기존 거래, 새 기록이면 빠른 기록에서 넘어온 값 */
  initial: TxnDraft;
  /** 기존 거래라면 id를 포함해 반환한다. */
  onSubmit: (draft: TxnDraft) => void;
  onEdit?: () => void;
}

export function TxnForm({ id, initial, onSubmit, onEdit }: TxnFormProps) {
  const {
    type, changeType, cats, cat, setCat, label, setLabel,
    counterparty, setCounterparty, note, setNote,
    date, setDate, time, setTime, amount, setAmount, numeric, amountError, dateError, submit,
  } = useTxnForm(initial, onSubmit);

  return (
    <form id={id} className={f.form} onSubmit={submit} onChange={onEdit} noValidate>
      <TxnTypeSelector
        size="lg"
        value={type}
        onChange={(next) => {
          if (next !== type) onEdit?.();
          changeType(next);
        }}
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
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </Field>

      <div className={f.row2}>
        <Field label="날짜" error={dateError}>
          <input
            type="date"
            value={date}
            required
            onChange={(e) => setDate(e.target.value)}
          />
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
            <Chip key={c} selected={cat === c} onClick={() => {
              if (c !== cat) onEdit?.();
              setCat(c);
            }}>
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

      <Field label={type === "in" ? "입금자" : "받는 분"}>
        <input
          value={counterparty}
          onChange={(e) => setCounterparty(e.target.value)}
          placeholder="이름 또는 업체명 (선택)"
          autoComplete="off"
          enterKeyHint="next"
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
