import { useState, type FormEvent } from "react";
import { isValidYmd, toLocalYmd } from "@/lib/date";
import { catsFor, nowHm, txnAmountError } from "@/lib/txn-parse";
import type { TxnDraft, TxnType } from "@/types";

/** 거래 폼의 초기값, 검증, 저장 형식은 PC 모달과 모바일 시트에서 동일하다. */
export function useTxnForm(initial: TxnDraft, onSubmit: (draft: TxnDraft) => void) {
  const [type, setType] = useState<TxnType>(initial.type ?? "out");
  const [amount, setRawAmount] = useState(initial.amount ? String(Math.abs(initial.amount)) : "");
  const [now] = useState(() => new Date());
  const today = toLocalYmd(now);
  const initialDate = initial.date ?? today;
  const [date, setDate] = useState(initialDate);
  const [enteredTime, setTime] = useState<string>();
  const [cat, setCat] = useState(initial.cat || catsFor(type)[0]);
  const [label, setLabel] = useState(initial.label ?? "");
  const [counterparty, setCounterparty] = useState(initial.counterparty ?? "");
  const [note, setNote] = useState(initial.note ?? initial.memo ?? "");
  const [submitted, setSubmitted] = useState(false);

  const base = catsFor(type);
  const cats = base.includes(cat) ? base : [cat, ...base];
  const numeric = Number(amount);
  const initialTime = initial.id != null || date === initialDate ? initial.time : undefined;
  const time = enteredTime ?? initialTime ?? (initial.id == null && date === today ? nowHm(now) : "");
  const amountError = txnAmountError(numeric);
  const dateError = isValidYmd(date) ? "" : "날짜를 골라 주세요.";

  const changeType = (next: TxnType) => {
    setType(next);
    const nextCats = catsFor(next);
    if (!nextCats.includes(cat)) setCat(nextCats[0]);
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    if (amountError || dateError) return;
    onSubmit({
      ...initial,
      type,
      amount: type === "out" ? -numeric : numeric,
      cat,
      label: label.trim() || cat,
      counterparty: counterparty.trim(),
      note: note.trim() || undefined,
      memo: note.trim() || undefined,
      date,
      time: time || undefined,
    });
  };

  return {
    type, changeType, cats, cat, setCat, label, setLabel,
    counterparty, setCounterparty, note, setNote,
    date, setDate, time, setTime, numeric, submit,
    amount: amount.length > 12 ? amount : amount ? numeric.toLocaleString("ko-KR") : "",
    setAmount: (value: string) => setRawAmount(value.replace(/\D/g, "").replace(/^0+(?=\d)/, "")),
    amountError: submitted ? amountError : "",
    dateError: submitted ? dateError : "",
  };
}
