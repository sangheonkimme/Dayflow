import { downloadBlob } from "./download";
import type { Txn } from "@/types";
import { toLocalYmd } from "@/lib/date";

/** CSV 셀 이스케이프 — 콤마/따옴표/줄바꿈 포함 시 큰따옴표로 감싸고 내부 따옴표는 중복 처리. */
const csvCell = (value: unknown): string => {
  const text = value == null ? "" : String(value);
  // 기록의 텍스트는 스프레드시트에서 수식으로 해석되지 않게 한다.
  const safe = typeof value === "string" && /^(?:[\t\r\n]|\s*[=+\-@])/.test(text)
    ? "'" + text
    : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

// 설정과 월별 거래 화면의 기존 열 뒤에 거래 상대를 붙인다.
const columns = {
  settings: ["날짜", "시간", "구분", "내용", "카테고리", "결제수단", "금액", "메모", "거래 상대"],
  monthly: ["날짜", "시간", "내역", "메모", "분류", "결제수단", "유형", "금액", "거래 상대"],
} as const;

export function buildTransactionsCsv(
  txns: readonly Txn[],
  layout: keyof typeof columns = "settings",
): string {
  const rows = txns.map((t) => {
    const type = t.type === "in" ? "수입" : "지출";
    const amount = t.type === "in" ? Math.abs(t.amount) : -Math.abs(t.amount);
    const memo = t.memo ?? t.note;
    const row = layout === "monthly"
      ? [t.date, t.time, t.label, memo, t.cat, t.pay, type, amount]
      : [t.date, t.time, type, t.label, t.cat, t.pay, amount, memo];
    return [...row, t.counterparty].map(csvCell).join(",");
  });
  return "\uFEFF" + [columns[layout].join(","), ...rows].join("\r\n");
}

/** 전체 데이터 → 정렬된 JSON 문자열(버전/시각 메타 포함). */
export const buildFullExportJson = (payload: Record<string, unknown>): string =>
  JSON.stringify(
    { version: 1, exportedAt: new Date().toISOString(), data: payload },
    null,
    2,
  );

/** 문자열 콘텐츠를 파일로 다운로드. */
export const triggerDownload = (
  filename: string,
  content: string,
  mime: string,
): void => {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  downloadBlob(blob, filename);
};

/** "dayflow-export-YYYY-MM-DD.ext" 형태 파일명 생성. */
export const exportFilename = (base: string, ext: string): string => {
  const date = toLocalYmd(new Date());
  return `${base}-${date}.${ext}`;
};
