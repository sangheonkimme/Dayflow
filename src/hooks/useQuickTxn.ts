import { categoryHistory } from "@/lib/category-history";
import { useMemo, useState } from "react";
import { useToday } from "@/hooks/useToday";
import { quickTxnDate } from "@/lib/quick-txn-date";
import { frequentRecords, parseQuickTxn, type FrequentRecord } from "@/lib/txn-parse";
import type { Txn, TxnType } from "@/types";

export function useQuickTxn(all: readonly Txn[], type: TxnType, initialText = "") {
  const today = useToday();
  const [text, setText] = useState(initialText);
  const [picked, setPicked] = useState<{ record: FrequentRecord; prefix: string }>();
  const lookup = useMemo(() => categoryHistory(all), [all]);
  const frequent = useMemo(() => frequentRecords(all, type, 4, today), [all, type, today]);
  const parsed = useMemo(() => {
    if (!text.trim()) return null;
    const result = parseQuickTxn(text.trim(), type, today, lookup);
    if (!picked) return result;
    // 상호의 숫자나 날짜 표현이 금액과 거래일을 덮어쓰지 않도록 원래 값을 쓴다.
    const { record, prefix } = picked;
    const { date, dayLabel, dateError } = quickTxnDate(prefix, today);
    return {
      date, dayLabel, dateError,
      label: record.label, cat: record.cat || result.cat, amount: record.amount, fallbackLabel: false,
    };
  }, [text, type, today, picked, lookup]);

  function edit(value: string) {
    setText(value);
    setPicked(undefined);
  }

  function pick(record: FrequentRecord) {
    const prefix = parsed && !parsed.dateError && parsed.dayLabel !== "오늘" ? parsed.dayLabel + " " : "";
    setText(prefix + record.label + " " + record.amount.toLocaleString("ko-KR"));
    setPicked({ record, prefix });
  }

  return { text, parsed, frequent, edit, pick };
}
