import {
  cloneElement,
  useId,
  type AriaAttributes,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
} from "react";
import { cx } from "./cx";
import styles from "./Field.module.css";
import accessibility from "./visuallyHidden.module.css";

// docs/redesign-2026-12.md §4 — Field
// 라벨 + 입력 상자(44px) + 도움말/오류 문구.
// 입력 컨트롤은 children 으로 하나만 넣는다 (<input>, <select>, <textarea>).
// Field 가 컨트롤에 id · aria-describedby · aria-invalid 를 채워 라벨/문구와 연결한다.
// 컨트롤 자체의 테두리·바탕은 지우고 바깥 상자가 그린다 → 화면 쪽 스타일 불필요.
//
//   <Field label="금액" error={amountError}>
//     <input inputMode="numeric" value={v} onChange={(e) => setV(e.target.value)} />
//   </Field>
//
//   <Field label="거래 검색" hideLabel leading={<Icon name="search" size={16} />}>
//     <input type="search" placeholder="가게 이름, 메모로 찾기" />
//   </Field>

/** Field 가 children 컨트롤에 넣어 주는 속성 */
export interface FieldControlProps {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: AriaAttributes["aria-invalid"];
}

interface FieldOwnProps {
  label: ReactNode;
  /** 라벨을 화면에서 숨긴다(스크린리더에는 읽힘). 검색창처럼 자리표시자로 충분할 때. */
  hideLabel?: boolean;
  /** 도움말 한 줄. 오류가 있으면 오류 문구가 대신 보인다. */
  hint?: ReactNode;
  /** 오류 문구. 값이 있으면 상자 테두리가 --alert, 컨트롤에 aria-invalid. */
  error?: ReactNode;
  /** 상자 안 왼쪽 (아이콘 등) */
  leading?: ReactNode;
  /** 상자 안 오른쪽 (단위 "원", 단축키 등) */
  trailing?: ReactNode;
  /** 바깥 래퍼 className */
  className?: string;
  /** 입력 컨트롤 하나 */
  children: ReactElement<FieldControlProps>;
}

export type FieldProps = FieldOwnProps &
  Omit<HTMLAttributes<HTMLDivElement>, keyof FieldOwnProps>;

function hasContent(node: ReactNode): boolean {
  return node != null && node !== false && node !== "";
}

export function Field({
  label,
  hideLabel = false,
  hint,
  error,
  leading,
  trailing,
  className,
  children,
  ...rest
}: FieldProps) {
  const autoId = useId();
  const childProps = children.props;
  const controlId = childProps.id ?? `${autoId}-control`;
  const invalid = hasContent(error);
  const message = invalid ? error : hint;
  const messageId = hasContent(message) ? `${autoId}-message` : undefined;
  const describedBy =
    [childProps["aria-describedby"], messageId].filter(Boolean).join(" ") ||
    undefined;

  const control = cloneElement(children, {
    id: controlId,
    "aria-describedby": describedBy,
    "aria-invalid": invalid ? true : childProps["aria-invalid"],
  });

  return (
    <div
      {...rest}
      className={cx(styles.field, invalid && styles.invalid, className)}
    >
      <label
        htmlFor={controlId}
        className={cx(styles.label, hideLabel && accessibility.visuallyHidden)}
      >
        {label}
      </label>
      <div className={styles.box}>
        {hasContent(leading) && <span className={styles.affix}>{leading}</span>}
        {control}
        {hasContent(trailing) && (
          <span className={styles.affix}>{trailing}</span>
        )}
      </div>
      {messageId && (
        <p
          id={messageId}
          className={invalid ? styles.error : styles.hint}
          role={invalid ? "alert" : undefined}
        >
          {message}
        </p>
      )}
    </div>
  );
}
