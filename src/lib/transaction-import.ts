import { categoryKey } from "./ledger-automation";
import { categoryHistory } from "./category-history";
import type { Txn } from "@/types";
import { catsFor } from "./txn-parse";
import { parseWoori, statementCategory, type TransferType } from "./woori-import";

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

export interface ImportMatch {
  /** 같은 파일의 앞선 행이면 그 줄 번호. 없으면 이미 저장된 거래다. */
  line?: number;
  date: string;
  time?: string;
  label: string;
  amount: number;
}

export interface ImportRow {
  line: number;
  txn: Txn;
  duplicate: boolean;
  transfer: boolean;
  selected: boolean;
  sourceLabel?: string;
  /** 이체 의심 거래의 원문(적요 · 기재내용). 저장하지 않는다. */
  source?: string;
  transferType?: TransferType;
  /** 날짜·시각·금액이 같아 중복으로 본 거래. */
  duplicateOf?: ImportMatch;
  /** 같은 상대·금액의 이전 거래에서 거래명과 분류를 채웠다. */
  suggested?: boolean;
  /** 같은 상대의 이전 용도. 금액이 달라 채우지 않고 안내만 한다. */
  previous?: Pick<Txn, "label" | "cat">;
  categoryPicked?: boolean;
  ruleApplied?: boolean;
  originalMerchant?: string;
}

// 거래처를 편집한 뒤에도 재가져오기를 감지한다. 같은 분에 같은 금액의
// 정상 거래도 있을 수 있어 자동 삭제하지 않고 확인 대상으로만 표시한다.
function fingerprint(txn: Pick<Txn, "date" | "time" | "amount">) {
  return [txn.date, txn.time || "00:00", txn.amount].join("|");
}

type Purpose = Pick<Txn, "label" | "cat"> & { amounts: Set<number> };

// 이름이 같아도 입금과 출금은 분리한다. 마스킹된 이름과 여러 용도는 추측하지 않는다.
function previousPurposes(existing: readonly Txn[]) {
  const purposes = new Map<string, Purpose | null>();
  for (const { counterparty, type, label, cat, amount } of existing) {
    const name = counterparty?.trim();
    if (!name || /[*＊○●]/.test(name)) continue;
    const key = type + ":" + name;
    const prev = purposes.get(key);
    const valid = label.trim() && label !== name && label !== "이체" && cat && catsFor(type).includes(cat);
    const conflict = prev === null || (prev && (prev.label !== label || prev.cat !== cat));
    purposes.set(key, valid && !conflict
      ? { label, cat, amounts: new Set([...(prev?.amounts ?? []), amount]) }
      : null);
  }
  return purposes;
}

export function editImportLabel(row: ImportRow, label: string): ImportRow {
  const cat = row.categoryPicked || row.ruleApplied ? row.txn.cat : statementCategory(label, row.txn.type);
  return { ...row, suggested: false, txn: { ...row.txn, label, cat } };
}

/** 금액이 달라 안내만 한 이전 용도를 채우고 가져오기에 포함한다. */
export function applyPrevious(row: ImportRow): ImportRow {
  if (!row.previous) return row;
  const { previous, ...rest } = row;
  const cat = row.categoryPicked || row.ruleApplied ? row.txn.cat : previous.cat;
  return { ...rest, selected: true, txn: { ...row.txn, label: previous.label, cat } };
}

export function reviewStatement(text: string, existing: readonly Txn[], rules?: ReadonlyMap<string, string>) {
  if (text.length > MAX_BYTES || new TextEncoder().encode(text).length > MAX_BYTES) {
    throw new Error("내역을 1MB 이하로 나눠 주세요.");
  }
  const parsed = parseWoori(text);
  const purposes = previousPurposes(existing);
  // 같은 거래명으로 저장한 분류가 한 가지면 그 분류를 쓴다. 이체 상대방 기준 용도가 있으면 그쪽이 우선이다.
  const lookup = categoryHistory(existing);
  // 저장된 거래 하나는 한 행과만 짝짓는다. 같은 거래가 파일에 두 번 있으면 두 번째는 앞선 행을 가리킨다.
  const saved = new Map<string, ImportMatch[]>();
  for (const { date, time, label, amount } of existing) {
    const key = fingerprint({ date, time, amount });
    saved.set(key, [...(saved.get(key) ?? []), { date, time, label, amount }]);
  }
  const seen = new Map<string, ImportMatch>();
  const rows: ImportRow[] = parsed.rows.map(({ line, txn, transfer, sourceLabel, source, transferType }) => {
    const key = fingerprint(txn);
    const duplicateOf = saved.get(key)?.shift() ?? seen.get(key);
    if (!seen.has(key)) seen.set(key, { line, date: txn.date, time: txn.time, label: txn.label, amount: txn.amount });
    const purpose = sourceLabel && txn.counterparty
      ? purposes.get(txn.type + ":" + txn.counterparty) : null;
    // 같은 사람에게 같은 금액을 보낸 거래(월세 등)만 용도를 채우고 기본으로 포함한다.
    // 요금 자동이체도 지출이라 기본으로 포함하고, 카드대금·저축 자동이체는 제외한다.
    const merchant = txn.counterparty || (!transfer || transferType === "bill" ? txn.label : undefined);
    const category = rules?.get(categoryKey(txn.type, merchant));
    const same = !!purpose && purpose.amounts.has(txn.amount);
    return {
      line, duplicate: !!duplicateOf, transfer, selected: !duplicateOf && (!transfer || same || transferType === "bill"),
      suggested: same,
      ...(merchant && !txn.counterparty ? { originalMerchant: merchant } : {}),
      ...(category ? { ruleApplied: true } : {}),
      ...(sourceLabel ? { sourceLabel } : {}),
      ...(source ? { source } : {}),
      ...(transferType ? { transferType } : {}),
      ...(duplicateOf ? { duplicateOf } : {}),
      ...(purpose && !same ? { previous: { label: purpose.label, cat: purpose.cat } } : {}),
      txn: {
        ...txn,
        // 상대방만 있는 이체는 거래명이 '이체'라 거래명 이력으로 분류를 고르지 않는다.
        cat: category ?? (same ? purpose.cat : (!sourceLabel && lookup(txn.type, txn.label)) || txn.cat),
        ...(same ? { label: purpose.label } : {}),
        id: crypto.randomUUID(),
      },
    };
  });
  return { rows, errors: parsed.errors };
}

export function importSummary(rows: readonly ImportRow[]) {
  let income = 0;
  let expense = 0;
  let invalidCount = 0;
  const items: Txn[] = [];
  for (const { selected, txn } of rows) {
    if (!selected) continue;
    const label = txn.label.trim();
    if (!label) invalidCount++;
    if (txn.type === "in") income += txn.amount;
    else expense += Math.abs(txn.amount);
    items.push({ ...txn, label, counterparty: txn.counterparty?.trim() || undefined });
  }
  return { items, invalid: invalidCount > 0, invalidCount, income, expense };
}
