// className 병합 — 거짓 값은 건너뛴다. CSS 모듈에서 조건부 클래스에 사용한다.
export function cx(
  ...parts: Array<string | false | null | undefined>
): string {
  return parts.filter(Boolean).join(" ");
}
