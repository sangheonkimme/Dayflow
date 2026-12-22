import dynamic from "next/dynamic";

export const TransactionImport = dynamic(
  () => import("./TransactionImport").then((module) => module.TransactionImport),
  { loading: () => <p role="status">거래 가져오기를 열고 있어요…</p> },
);
