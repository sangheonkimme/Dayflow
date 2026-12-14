// MobileApp이 setOpenTxn을 등록하면 외부 어디서든 openTxnDetail(txn) 호출 가능.
import type { Txn } from "@/types";

type TxnHandler = (txn: unknown) => void;

let _openTxnRef: TxnHandler | null = null;

export const setOpenTxnRef = (fn: TxnHandler | null) => {
  _openTxnRef = fn;
};

export const openTxnDetail = (txn: unknown) => {
  if (_openTxnRef) _openTxnRef(txn);
};

/** ReceiptSheet 가 읽는 모바일 상세 형태(name/amt/cat/sub/income/memo). */
export interface ReceiptDetail {
  id: Txn["id"];
  name: string;
  amt: number;
  cat: string;
  sub: string;
  income: boolean;
  memo?: string;
}

export const toReceiptDetail = (t: Txn): ReceiptDetail => ({
  id: t.id,
  name: t.label,
  amt: t.amount,
  cat: t.cat ?? "",
  sub: [`${t.date.slice(5).replace("-", ".")}${t.time ? " " + t.time : ""}`, t.pay]
    .filter(Boolean)
    .join(" · "),
  income: t.type === "in",
  memo: t.memo,
});
