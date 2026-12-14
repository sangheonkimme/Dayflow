// ============================================================
// Seed clock — 데모(mock) 시드 전용 날짜·난수 도우미
// ============================================================
//
// 시드는 모듈 로드 시점의 "오늘"을 기준으로 날짜를 굴린다.
// 난수는 고정 시드 기반(mulberry32)이라 같은 날 여러 번 불러도 결과가 같다.
// supabase 경로에서는 쓰지 않는다.

/** 모듈 로드 시점의 오늘 00:00 (로컬 시간) */
export const SEED_TODAY: Date = (() => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
})();

/** 데모 급여일 (매월). 이번 달 급여일이 아직 안 지났으면 지난달 급여까지만 생긴다. */
export const SEED_PAYDAY = 10;

/** 오늘 이후(오늘 포함) 첫 급여일 */
export function nextSeedPayday(): Date {
  const y = SEED_TODAY.getFullYear();
  const m = SEED_TODAY.getMonth();
  return SEED_TODAY.getDate() <= SEED_PAYDAY
    ? new Date(y, m, SEED_PAYDAY)
    : new Date(y, m + 1, SEED_PAYDAY);
}

/** 오늘 기준 n일 뒤(음수면 앞) 날짜 */
export function seedDay(offset: number): Date {
  return new Date(
    SEED_TODAY.getFullYear(),
    SEED_TODAY.getMonth(),
    SEED_TODAY.getDate() + offset,
  );
}

const pad2 = (n: number) => String(n).padStart(2, "0");

/** YYYY-MM-DD */
export function toYmd(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** 오늘 기준 n일 뒤의 YYYY-MM-DD */
export function seedYmd(offset: number): string {
  return toYmd(seedDay(offset));
}

/** MM.DD */
export function toMonthDot(d: Date): string {
  return `${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}`;
}

/** YYYY.MM.DD */
export function toFullDot(d: Date): string {
  return `${d.getFullYear()}.${toMonthDot(d)}`;
}

/** M월 D일 */
export function toKoMonthDay(d: Date): string {
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

/** 결정적 난수 생성기 (mulberry32). 같은 seed → 같은 수열. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
