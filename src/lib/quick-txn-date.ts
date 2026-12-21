import { isValidYmd, toLocalYmd } from "@/lib/date";

const offsets = new Map([
  ["그저께", -2], ["그제", -2], ["어제", -1], ["오늘", 0], ["내일", 1], ["모레", 2],
]);

// 금액보다 먼저 날짜를 분리한다. 4.5만, 4.5k 같은 금액은 날짜가 아니다.
const token = /(?<!\S)(?:그저께|그제|어제|오늘|내일|모레|(?:\d{4}년\s*)?\d{1,2}월\s*\d{1,2}일|(?:\d{4}[-/])?\d{1,2}[-/]\d{1,2})(?!\S)/g;

export function quickTxnDate(input: string, now: Date) {
  const matches = input.match(token) ?? [];
  const rest = input.replace(token, " ");
  const today = toLocalYmd(now);
  const word = matches[0];
  if (!word) return { rest, date: today, dayLabel: "오늘" };
  if (matches.length > 1) {
    return { rest, date: "", dayLabel: "날짜 확인", dateError: "날짜는 하나만 적어 주세요." };
  }

  const offset = offsets.get(word);
  if (offset !== undefined) {
    const date = new Date(now);
    date.setDate(date.getDate() + offset);
    return { rest, date: toLocalYmd(date), dayLabel: word };
  }

  const parts = word.match(/\d+/g)!;
  const [year, month, day] = parts.length === 3 ? parts : [today.slice(0, 4), ...parts];
  const date = [year, month.padStart(2, "0"), day.padStart(2, "0")].join("-");
  if (!isValidYmd(date)) {
    return { rest, date: "", dayLabel: "날짜 확인", dateError: "달력에 있는 날짜를 적어 주세요." };
  }
  return { rest, date, dayLabel: date };
}
