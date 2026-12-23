import { TRANSACTION_IMPORT_LIMIT } from "@/data/source/types";
import { isValidYmd } from "@/lib/date";
import { parseQuickTxn, txnAmountError } from "@/lib/txn-parse";
import type { Txn } from "@/types";

type Delimiter = "|" | "\t" | ",";
type Columns = {
  date: number; kind: number; detail: number; debit: number; credit: number;
  amount?: number; direction?: number; time?: number;
  party?: number; sender?: number; recipient?: number;
};
type Format = { index: number; delimiter: Delimiter; columns: Columns; fieldCount: number };

/** 이체 의심 거래 중 안내를 달리할 종류. autopay 는 적요가 자동이체, cash 는 ATM·현금 입출금. */
/**
 * bill: 통신 요금·보험료처럼 지출로 보는 자동이체.
 * autopay: 카드대금·적금·대출 상환처럼 내 돈을 옮기는 자동이체. 카드 사용이나 저축과 겹친다.
 * cash: ATM·현금 입출금.
 */
export type TransferType = "bill" | "autopay" | "cash";

export interface WooriImportResult {
  rows: {
    line: number;
    txn: Omit<Txn, "id">;
    transfer: boolean;
    sourceLabel?: string;
    /** 이체 의심 거래의 원문(적요 · 기재내용). 미리보기에서 확인용으로만 보여 주고 저장하지 않는다. */
    source?: string;
    transferType?: TransferType;
  }[];
  errors: { line: number; message: string }[];
}

const DELIMITERS: readonly Delimiter[] = ["|", "\t", ","];
const DATE_TIME = /^(\d{4})([./-])(\d{1,2})\2(\d{1,2})(?:(?:\s+|T)(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
const PERSON_NAME = /^(?:[가-힣]{2,4}|[가-힣][*＊○●]{1,2}[가-힣])$/;
// 한글 네 글자 안팎의 기관·요금 이름("주택청약", "한국전력", "우리카드대금")을 사람으로 보지 않는다.
const INSTITUTION = /카드|적금|청약|저축|예금|펀드|증권|투자|대출|요금|전력|가스|수도|보험|생명|화재|통신|관리비|세금|국세|지방세|공과금|렌탈|회비|학원/;
const isPerson = (text: string) => PERSON_NAME.test(text) && !INSTITUTION.test(text);

function splitFields(line: string, delimiter: Delimiter): string[] | null {
  const fields: string[] = [];
  let start = 0;
  let quoteStart = -1;
  let quoteEnd = -1;
  let started = false;
  const append = (end: number) => {
    const value = quoteStart < 0
      ? line.slice(start, end)
      : line.slice(quoteStart + 1, quoteEnd).replace(/""/g, '"');
    fields.push(value.trim());
  };

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (quoteStart >= 0 && quoteEnd < 0) {
      if (char === '"') {
        if (line[i + 1] === '"') i++;
        else quoteEnd = i;
      }
    } else if (char === delimiter) {
      append(i);
      start = i + 1;
      quoteStart = -1;
      quoteEnd = -1;
      started = false;
    } else if (quoteEnd >= 0) {
      if (char.trim()) return null;
    } else if (char === '"' && !started) quoteStart = i;
    else if (char.trim()) started = true;
  }
  if (quoteStart >= 0 && quoteEnd < 0) return null;
  append(line.length);
  if (delimiter === "|" && line.trimStart().startsWith("|")) {
    fields.shift();
    if (line.trimEnd().endsWith("|")) fields.pop();
  }
  return fields;
}

function headerColumns(fields: string[]): Columns | null {
  const cells = fields.map((field) => field.replace(/\s/g, "").replace(/\(원\)$/, ""));
  let duplicate = false;
  const find = (...names: string[]) => {
    const first = cells.findIndex((cell) => names.includes(cell));
    if (first >= 0 && cells.slice(first + 1).some((cell) => names.includes(cell))) duplicate = true;
    return first;
  };

  const date = find("거래일시", "거래일자", "거래일", "일자");
  const kind = find("적요", "거래구분", "거래유형");
  // "받는분/보낸분"처럼 한 열에 합쳐진 상대방은 기재내용으로 읽고, 이름이면 상대방으로 분리한다.
  const detail = find("기재내용", "거래내용", "내용", "받는분/보낸분", "보낸분/받는분", "거래처");
  const debit = find("찾으신금액", "출금금액", "출금액", "출금", "찾으신돈");
  const credit = find("맡기신금액", "입금금액", "입금액", "입금", "맡기신돈");
  const time = find("거래시간", "시간");
  const amount = find("거래금액", "금액");
  const direction = find("입출금", "입출금구분", "구분");
  const columns = {
    date, kind, detail, debit, credit, time, amount, direction,
    party: find("거래상대방", "상대방", "이체자", "거래상대"),
    sender: find("입금자", "보낸분", "보내는분", "송금인", "입금자명"),
    recipient: find("받는분", "받으신분", "수취인", "수취인명"),
  };
  const rowDate = fields[/^\d+\.?$/.test(fields[0]) ? 1 : 0];
  if (DATE_TIME.test(rowDate) || Object.values(columns).filter((index) => index >= 0).length < 2) return null;
  const split = debit >= 0 && credit >= 0 && amount < 0;
  const single = debit < 0 && credit < 0 && amount >= 0;
  if (duplicate || date < 0 || (!split && !single) || (kind < 0 && detail < 0)) {
    throw new Error("은행 거래 내역의 헤더와 열 이름을 확인해 주세요.");
  }
  return columns;
}

function detectFormat(lines: string[]): Format | undefined {
  for (const [index, line] of lines.entries()) {
    if (!line.trim()) continue;
    for (const delimiter of DELIMITERS) {
      const fields = splitFields(line, delimiter);
      if (!fields) {
        if (line.includes(delimiter) && /거래일시|거래일자/.test(line) && /적요|기재\s*내용/.test(line)) {
          throw new Error("은행 거래 내역의 헤더와 열 이름을 확인해 주세요.");
        }
        continue;
      }
      const columns = headerColumns(fields);
      if (columns) return { index: index + 1, delimiter, columns, fieldCount: fields.length };

      const offset = /^\d+\.?$/.test(fields[0]) ? 1 : 0;
      // 헤더 없이는 금액의 천 단위 쉼표와 열 구분자를 구별할 수 없다.
      if (delimiter !== "," && fields.length >= offset + 5 && DATE_TIME.test(fields[offset])) {
        return {
          index,
          delimiter,
          columns: { date: offset, kind: offset + 1, detail: offset + 2, debit: offset + 3, credit: offset + 4 },
          fieldCount: fields.length,
        };
      }
    }
  }
}

function parseDateTime(value: string) {
  const match = DATE_TIME.exec(value);
  if (!match) return null;
  const [, year, , month, day, hours, minutes, seconds] = match;
  const date = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  if (!isValidYmd(date) || Number(hours) > 23 || Number(minutes) > 59 || Number(seconds) > 59) {
    return null;
  }
  return hours ? { date, time: `${hours.padStart(2, "0")}:${minutes}` } : { date };
}

function parseAmount(value: string): number | null {
  if (!value || value === "-") return 0;
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\s*원)?$/.test(value)) return null;
  const amount = Number(value.replace(/,|\s*원$/g, ""));
  return amount === 0 || !txnAmountError(amount) ? amount : null;
}

// 은행 접두사 다음에 이름이 있는 경우에만 분리한다. 상호와 명세는 원문으로 확인할 수 있다.
// 토스는 "토스페이먼츠" 같은 상호와 구별하도록 뒤에 띄어쓰기나 구분 기호가 올 때만 접두사로 본다.
const BANK_PREFIX = /^(?:NH농협|농협|KB국민|국민|우리|하나|신한|IBK기업|기업|카카오뱅크|케이뱅크|토스뱅크|토스(?=[ :·-])|수협|새마을금고|우체국)(?:은행)?[ :·-]*/i;
// ATM·현금 입출금은 기재내용이 "현금인출"처럼 사람 이름 모양이어도 상대방이 아니다.
const CASH_KIND = /ATM|CD/i;
const CASH_DETAIL = /현금\s*(?:인출|출금|입금)/;
// 자동이체 중 지출이 아닌 것. 나머지 자동이체는 요금으로 본다.
const OWN_MONEY = /카드|적금|청약|저축|예금|펀드|증권|투자|대출|이체/;

export function statementCategory(label: string, type: Txn["type"]) {
  const cat = parseQuickTxn(label, type).cat;
  // 출처가 불분명한 입금을 빠른 입력의 기본 월급 분류로 저장하지 않는다.
  return type === "in" && cat === "월급" && !/월급|급여/.test(label) ? "기타" : cat;
}

function parseRow(fields: string[], columns: Columns): Omit<WooriImportResult["rows"][number], "line"> | string {
  if (fields.length <= Math.max(...Object.values(columns))) {
    return "거래에 필요한 열이 빠져 있어요.";
  }
  const time = fields[columns.time ?? -1];
  const date = parseDateTime(fields[columns.date] + (time ? " " + time : ""));
  if (!date) return "거래일시를 확인해 주세요.";
  let debit = parseAmount(fields[columns.debit]);
  let credit = parseAmount(fields[columns.credit]);
  if (columns.amount !== undefined && columns.amount >= 0) {
    const raw = fields[columns.amount].replace(/^−/, "-");
    const amount = parseAmount(raw.replace(/^[+-]/, ""));
    const direction = fields[columns.direction ?? -1] || "";
    const outgoing = ["출금", "지출"].includes(direction);
    const incoming = ["입금", "수입"].includes(direction);
    if (amount === null || !amount) return "거래금액을 확인해 주세요.";
    if (direction && !outgoing && !incoming) return "입출금 구분을 확인해 주세요.";
    if ((!direction && !/^[+-]/.test(raw)) || (incoming && raw.startsWith("-")) || (outgoing && raw.startsWith("+"))) {
      return "입출금 구분이나 금액의 부호를 확인해 주세요.";
    }
    debit = outgoing || raw.startsWith("-") ? amount : 0;
    credit = debit ? 0 : amount;
  }
  if (debit === null || credit === null) return "출금·입금 금액을 확인해 주세요.";
  if ((debit > 0) === (credit > 0)) return "출금과 입금 중 한쪽에만 금액이 있어야 해요.";

  const kind = fields[columns.kind] ?? "";
  const detail = fields[columns.detail] ?? "";
  const label = detail || kind;
  if (!label) return "기재내용이나 적요가 필요해요.";

  const type = debit > 0 ? "out" : "in";
  const cat = statementCategory(label, type);
  const partyColumn = type === "in" ? columns.sender : columns.recipient;
  const explicit = fields[partyColumn ?? -1] || fields[columns.party ?? -1];
  const cash = CASH_KIND.test(kind) || CASH_DETAIL.test(detail);
  const name = detail.replace(BANK_PREFIX, "");
  const bankName = !cash && name !== detail && isPerson(name) && !/카드|체크/.test(kind) && cat === "기타";
  const transferKind = /이체|송금|오픈뱅킹/.test(kind);
  // 적요가 없는 형식("받는분/보낸분" 한 열 등)에서는 사람 이름 모양이면 이체로 본다.
  const namedTransfer = bankName || (!cash && isPerson(detail) && cat === "기타" &&
    (transferKind || !kind || /모바일|인터넷|타행|입금|출금/i.test(kind)));
  const transfer = !!explicit || transferKind || namedTransfer || cash || cat === "이체";
  // 사람에게 보내는 자동이체는 일반 이체처럼 다룬다(원문에 자동이체가 남는다).
  const autopay = /자동\s*이체/.test(kind) && !namedTransfer;
  const bill = autopay && !OWN_MONEY.test(detail);
  const transferType = cash ? "cash" : bill ? "bill" : autopay ? "autopay" : undefined;
  const counterparty = explicit || (bankName ? name : namedTransfer ? detail : undefined);
  const partyOnly = counterparty && (counterparty === name || counterparty === detail || !detail || /^(이체|송금)$/.test(detail));
  const txn: Omit<Txn, "id"> = {
    ...date, label: partyOnly ? "이체" : label, amount: credit - debit, type,
    // 요금 자동이체는 이체가 아니라 지출이라 분류를 추정하고, 모르면 '기타'로 둔다.
    cat: partyOnly || (transfer && !bill && cat === "기타") ? "이체" : cat,
    ...(counterparty ? { counterparty } : {}),
  };
  return {
    txn, transfer,
    ...(partyOnly ? { sourceLabel: label } : {}),
    ...(transfer ? { source: [kind, detail].filter(Boolean).join(" · ") } : {}),
    ...(transferType ? { transferType } : {}),
  };
}

export function parseWoori(text: string): WooriImportResult {
  const lines = text.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/);
  const format = detectFormat(lines);
  if (!format) throw new Error("은행 거래 내역 형식을 확인해 주세요. CSV는 열 제목을 포함해야 해요.");

  const result: WooriImportResult = { rows: [], errors: [] };
  let columns = format.columns;
  let fieldCount = format.fieldCount;
  let rowCount = 0;
  for (let index = format.index; index < lines.length; index++) {
    if (!lines[index].trim()) continue;
    const fields = splitFields(lines[index], format.delimiter);
    if (fields?.length && fields.every((field) => /^:?-{3,}:?$/.test(field))) continue;
    const header = fields && headerColumns(fields);
    if (fields && header) {
      columns = header;
      fieldCount = fields.length;
      continue;
    }

    rowCount++;
    if (rowCount > TRANSACTION_IMPORT_LIMIT) {
      throw new Error(`거래 내역은 한 번에 ${TRANSACTION_IMPORT_LIMIT}행까지 가져올 수 있어요.`);
    }
    const parsed = fields && (format.delimiter !== "," || fields.length === fieldCount)
      ? parseRow(fields, columns)
      : "열 구분이나 따옴표를 확인해 주세요.";
    const line = index + 1;
    if (typeof parsed === "string") result.errors.push({ line, message: parsed });
    else result.rows.push({ line, ...parsed });
  }
  return result;
}
