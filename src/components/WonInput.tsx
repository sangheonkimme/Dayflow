interface WonInputProps {
  id: string;
  value: number;
  onChange: (value: number) => void;
  "aria-describedby"?: string;
}

/** 계산기용 원 단위 입력. 월급을 연봉으로 환산해도 정수 정밀도를 유지한다. */
export function WonInput({ value, onChange, ...props }: WonInputProps) {
  return (
    <input
      {...props}
      type="text"
      inputMode="numeric"
      value={value.toLocaleString("ko-KR")}
      onChange={(event) => {
        const next = Number(event.target.value.replace(/[^0-9]/g, ""));
        if (Number.isSafeInteger(next * 12)) onChange(next);
      }}
    />
  );
}
