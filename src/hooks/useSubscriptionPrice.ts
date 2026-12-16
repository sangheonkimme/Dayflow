import { useState } from "react";
import { txnAmountError } from "@/lib/txn-parse";

/** 허용 범위 밖의 금액도 숫자 변환으로 반올림하지 않고 입력 그대로 남긴다. */
export function useSubscriptionPrice(initial?: number) {
  const [digits, setDigits] = useState(initial === undefined ? "" : String(initial));
  const amount = Number(digits);
  const error = txnAmountError(amount);
  return {
    amount,
    error,
    formatted: error ? digits : amount.toLocaleString("ko-KR"),
    setPrice: (value: string) => setDigits(value.replace(/\D/g, "").replace(/^0+(?=\d)/, "")),
  };
}
