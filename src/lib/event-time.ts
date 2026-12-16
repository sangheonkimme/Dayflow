const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** 시작을 옮겨도 같은 날 안에서 기존 일정 길이를 유지한다. */
export function moveEventEnd(start: string, end: string, nextStart: string): string {
  if (!start || !end || !nextStart || end <= start) return end;
  const next = minutes(nextStart);
  const shiftedEnd = Math.min(23 * 60 + 59, next + minutes(end) - minutes(start));
  if (shiftedEnd <= next) return "";
  const hour = String(Math.floor(shiftedEnd / 60)).padStart(2, "0");
  const minute = String(shiftedEnd % 60).padStart(2, "0");
  return `${hour}:${minute}`;
}
