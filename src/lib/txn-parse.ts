import { toLocalYmd } from "@/lib/date";
import type { Txn, TxnDraft, TxnType } from "@/types";

// ============================================================
// PC와 모바일 빠른 기록에서 같은 분류와 금액·날짜 해석 규칙을 사용한다.
// ============================================================

export const OUT_CATS = [
  "식비",
  "카페",
  "주거",
  "교통",
  "유류비",
  "쇼핑",
  "여가",
  "건강",
  "구독",
  "이체",
  "기타",
] as const;
export const IN_CATS = ["월급", "보너스", "부수입", "환급", "이체", "기타"] as const;

export const catsFor = (type: TxnType): readonly string[] =>
  type === "in" ? IN_CATS : OUT_CATS;

/** 해석할 단서가 없을 때의 분류 (PC 빠른 기록과 같다) */
export const fallbackCat = (type: TxnType): string =>
  type === "in" ? "월급" : "기타";

// 분류 이름이 없어도 흔한 낱말로 분류를 짐작한다.
const CAT_HINTS: Record<TxnType, Array<{ test: RegExp; cat: string }>> = {
  out: [
    { test: /주유|유류비|휘발유|경유비|경유차|디젤|기름값|기름비|GS칼텍스|에쓰오일|S-OIL|오일뱅크|LPG충전소/i, cat: "유류비" },
    { test: /커피|카페|스타벅스|스벅|투썸|이디야|빽다방|아메리카노|라떼|starbucks|coffee|café/i, cat: "카페" },
    {
      test: /점심|저녁|아침|밥|배달|편의점|GS25|세븐일레븐|간식|마트|장보기|식당/i,
      cat: "식비",
    },
    { test: /택시|버스|지하철|기차|ktx|srt|주차|교통/i, cat: "교통" },
    { test: /월세|관리비|전기|가스|수도|인터넷/, cat: "주거" },
    { test: /넷플릭스|유튜브|스포티파이|멜론|구독/, cat: "구독" },
    // "약"은 청약·예약·계약·약속 같은 낱말에 걸리지 않게 앞뒤를 본다.
    { test: /병원|약국|(?<![청예계절요공])약(?!속|관)|헬스|운동/, cat: "건강" },
    { test: /영화|게임|여행|공연|전시/, cat: "여가" },
    { test: /쿠팡|옷|신발|다이소|쇼핑/, cat: "쇼핑" },
    { test: /송금|이체/, cat: "이체" },
  ],
  in: [
    { test: /월급|급여/, cat: "월급" },
    { test: /보너스|상여|성과급/, cat: "보너스" },
    { test: /환급|환불/, cat: "환급" },
    { test: /용돈|알바|부업|이자|배당/, cat: "부수입" },
    { test: /송금|이체/, cat: "이체" },
  ],
};

const DAY_WORDS: Array<{ test: RegExp; back: number; label: string }> = [
  { test: /그저께|그제/, back: 2, label: "그제" },
  { test: /어제/, back: 1, label: "어제" },
  { test: /오늘/, back: 0, label: "오늘" },
];

/** DB numeric(14,2)에 저장할 수 있는 원 단위 금액. */
export function txnAmountError(amount: number): string {
  if (amount <= 0) return "금액을 적어 주세요.";
  if (!Number.isSafeInteger(amount) || amount >= 1e12) return "금액은 12자리까지 입력할 수 있어요.";
  return "";
}

export interface QuickParse {
  /** 양수 금액 (원). 못 찾으면 0 */
  amount: number;
  cat: string;
  /** 거래 이름 — 금액·날짜 낱말을 뺀 나머지. 비면 분류 이름 */
  label: string;
  /** 내용이 비어서 분류 이름을 대신 표시하는지 여부 */
  fallbackLabel: boolean;
  /** YYYY-MM-DD */
  date: string;
  /** "오늘" / "어제" / "그제" */
  dayLabel: string;
}

/**
 * 금액 표기: 8000 · 8,000 · 8천 · 4.5k · 3만 · 3w · 3만5천 · 12000원.
 * 숫자가 여럿이면("GS25 4800", "2호선 1400") 가장 큰 값을 금액으로 본다.
 * 영문 바로 뒤에 붙은 숫자(GS25)는 이름의 일부라 건너뛴다.
 */
function parseAmount(text: string) {
  const re = /(\d+(?:\.\d+)?)\s*(?:(만|w)\s*(?:(\d+)\s*천)?|(천|k))?\s*원?/gi;
  let best = { amount: 0, rest: text };
  for (const m of text.matchAll(re)) {
    const at = m.index ?? 0;
    if (at > 0 && /[A-Za-z]/.test(text[at - 1])) continue;
    const base = parseFloat(m[1]);
    const value = m[2]
      ? base * 10000 + (m[3] ? parseInt(m[3], 10) * 1000 : 0)
      : m[4]
        ? base * 1000
        : base;
    const amount = Math.round(value);
    if (Number.isSafeInteger(amount) && amount > best.amount) {
      // 같은 숫자가 상호에도 들어갈 수 있어 매치된 위치에서만 제거한다.
      best = { amount, rest: text.slice(0, at) + " " + text.slice(at + m[0].length) };
    }
  }
  return best;
}

/** "점심 9500", "어제 택시 12,000", "월급 320만" 같은 한 줄을 거래로 해석한다. */
export function parseQuickTxn(
  input: string,
  type: TxnType,
  now: Date = new Date(),
): QuickParse {
  const parsed = parseAmount(input.replace(/(\d),(?=\d)/g, "$1"));
  let rest = parsed.rest;
  const day = DAY_WORDS.find((d) => d.test.test(rest));
  if (day) rest = rest.replace(day.test, " ");
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (day?.back ?? 0));

  // 분류 이름을 그대로 적었으면 그 분류, 아니면 낱말로 짐작한다.
  const cats = catsFor(type);
  // 카페는 상호에도 흔하다. "카페봄"과 "카페 봄"은 보존하고 "봄 카페"는 분류 지정으로 읽는다.
  const named = cats.find((c) => {
    if (c === "이체") return false; // 자동이체 등 거래명은 유지한다.
    return c === "카페" ? /\s카페\s*$/.test(rest) : rest.includes(c);
  });
  let cat = named;
  if (named) {
    const stripped = rest.replace(named === "카페" ? /카페\s*$/ : named, " ");
    // "식비" 만 적었다면 이름으로 남겨 둔다.
    if (stripped.trim()) rest = stripped;
  } else {
    cat = CAT_HINTS[type].find((h) => h.test.test(rest))?.cat;
  }
  const finalCat = cat ?? fallbackCat(type);

  const label = rest.replace(/\s+/g, " ").trim();
  return {
    amount: parsed.amount,
    cat: finalCat,
    label: label || finalCat,
    fallbackLabel: !label,
    date: toLocalYmd(date),
    dayLabel: day?.label ?? "오늘",
  };
}

const pad2 = (n: number) => String(n).padStart(2, "0");
export const nowHm = (d: Date = new Date()) =>
  `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

/** 해석 결과 → 저장할 거래. 오늘 기록이면 지금 시각을 붙여 "최근 거래" 정렬이 맞게 한다. */
export function quickToDraft(p: QuickParse, type: TxnType, now: Date = new Date()): TxnDraft {
  const today = toLocalYmd(now);
  return {
    type,
    amount: type === "out" ? -p.amount : p.amount,
    cat: p.cat,
    label: p.label,
    date: p.date,
    ...(p.date === today ? { time: nowHm(now) } : {}),
  };
}

export interface FrequentRecord {
  label: string;
  cat?: string;
  amount: number;
}

/** 최근 90일 같은 유형 거래 중 자주 적은 (이름, 분류) 묶음 — 가장 최근 금액으로. */
export function frequentRecords(
  txns: readonly Txn[],
  type: TxnType,
  limit = 4,
  now: Date = new Date(),
): FrequentRecord[] {
  const since = toLocalYmd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 90));
  const map = new Map<string, { rec: FrequentRecord; count: number; last: string }>();
  for (const t of txns) {
    if (t.type !== type || t.date < since || !t.label) continue;
    const key = `${t.label}\u0000${t.cat ?? ""}`;
    const hit = map.get(key);
    const amount = Math.abs(t.amount);
    if (!hit) {
      map.set(key, { rec: { label: t.label, cat: t.cat, amount }, count: 1, last: t.date });
    } else {
      hit.count += 1;
      if (t.date > hit.last) {
        hit.last = t.date;
        hit.rec.amount = amount;
      }
    }
  }
  return [...map.values()]
    .filter((v) => v.count >= 2)
    .sort((a, b) => b.count - a.count || b.last.localeCompare(a.last))
    .slice(0, limit)
    .map((v) => v.rec);
}
