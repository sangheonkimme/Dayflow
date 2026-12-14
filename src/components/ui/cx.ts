// className 병합 — 거짓 값은 건너뛴다. ui/ 내부 전용 (배럴에서 내보내지 않음).
export function cx(
  ...parts: Array<string | false | null | undefined>
): string {
  return parts.filter(Boolean).join(" ");
}
