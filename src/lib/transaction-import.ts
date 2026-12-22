import { categoryHistory } from "./category-history";
import type { Txn } from "@/types";
import { parseWoori } from "./woori-import";

const MAX_BYTES = 1024 * 1024;

export async function readStatement(file: File): Promise<string> {
  if (!/\.(csv|tsv|txt)$/i.test(file.name)) {
    throw new Error("TXT, CSV 또는 TSV 파일을 선택해 주세요. 엑셀에서는 표를 복사해 붙여넣을 수 있어요.");
  }
  if (file.size > MAX_BYTES) throw new Error("파일을 1MB 이하로 나눠 주세요.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const encodings = bytes[0] === 255 && bytes[1] === 254 ? ["utf-16le"]
    : bytes[0] === 254 && bytes[1] === 255 ? ["utf-16be"]
    : ["utf-8", "euc-kr"];
  for (const encoding of encodings) {
    try {
      const text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
      if (!text.includes("\0")) return text;
    } catch {
      // 국내 은행에서 내려받은 CSV는 CP949로 저장되는 경우도 있다.
    }
  }
  throw new Error("문자를 읽을 수 없어요. UTF-8로 저장하거나 표를 복사해 붙여넣어 주세요.");
}

export interface ImportRow {
  line: number;
  txn: Txn;
  duplicate: boolean;
  transfer: boolean;
  selected: boolean;
}

// 거래처를 편집한 뒤에도 재가져오기를 감지한다. 같은 분에 같은 금액의
// 정상 거래도 있을 수 있어 자동 삭제하지 않고 확인 대상으로만 표시한다.
function fingerprint(txn: Pick<Txn, "date" | "time" | "amount">) {
  return [txn.date, txn.time || "00:00", txn.amount].join("|");
}

export function reviewStatement(text: string, existing: readonly Txn[]) {
  if (text.length > MAX_BYTES || new TextEncoder().encode(text).length > MAX_BYTES) {
    throw new Error("내역을 1MB 이하로 나눠 주세요.");
  }
  const parsed = parseWoori(text);
  const lookup = categoryHistory(existing);
  const known = new Set(existing.map(fingerprint));
  const rows: ImportRow[] = parsed.rows.map(({ line, txn, transfer }) => {
    const key = fingerprint(txn);
    const duplicate = known.has(key);
    known.add(key);
    return {
      line, duplicate, transfer, selected: !duplicate && !transfer,
      txn: { ...txn, cat: lookup(txn.type, txn.label) ?? txn.cat, id: crypto.randomUUID() },
    };
  });
  return { rows, errors: parsed.errors };
}

export function importSummary(rows: readonly ImportRow[]) {
  let income = 0;
  let expense = 0;
  let invalid = false;
  const items: Txn[] = [];
  for (const { selected, txn } of rows) {
    if (!selected) continue;
    const label = txn.label.trim();
    if (!label) invalid = true;
    if (txn.type === "in") income += txn.amount;
    else expense += Math.abs(txn.amount);
    items.push({ ...txn, label });
  }
  return { items, invalid, income, expense };
}
