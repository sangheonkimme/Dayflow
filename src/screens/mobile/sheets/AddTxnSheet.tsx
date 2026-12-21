"use client";
import { useToday } from "@/hooks/useToday";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { TxnTypeSelector } from "@/components/TxnTypeSelector";
import { Icon } from "@/components/Icon";
import { Amount, Badge, Button, Chip, Field } from "@/components/ui";
import { useTransactions } from "@/data/transactions";
import {
  catsFor,
  frequentRecords,
  parseQuickTxn,
  quickToDraft,
  txnAmountError,
  type FrequentRecord,
} from "@/lib/txn-parse";
import { SAVE_FAILED, useSheetAction } from "@/screens/mobile/sheets/useSheetAction";
import { Sheet } from "@/screens/mobile/sheets/Sheet";
import { TxnForm } from "@/screens/mobile/sheets/TxnForm";
import type { TxnDraft, TxnType } from "@/types";
import f from "./forms.module.css";
import styles from "./AddTxnSheet.module.css";

// ＋ 버튼의 빠른 기록 시트 (명세 §5.6).
// 유형 세그먼트 → 한 줄 입력 → 해석 결과(금액 + 분류·날짜) → 자주 쓰는 기록 → 자세히 입력 / 저장.
// 저장은 useTransactions().upsert — PC TxnModal 과 같은 Txn 모양.

const FOCUS_DELAY_MS = 280; // 시트 진입 트랜지션이 끝난 뒤 입력칸에 포커스

export interface AddTxnSheetProps {
  open: boolean;
  onClose: () => void;
  /** 처음 고를 유형 (홈 예산 카드의 "수입 기록하기" 는 in) */
  initialType?: TxnType;
}

export function AddTxnSheet({ open, onClose, initialType = "out" }: AddTxnSheetProps) {
  const { all, upsert } = useTransactions();
  const formId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<"quick" | "detailed">("quick");
  const [type, setType] = useState<TxnType>(initialType);
  const [text, setText] = useState("");
  /** 자주 쓰는 기록을 골랐을 때 그 기록의 분류를 그대로 쓴다 */
  const [pickedCat, setPickedCat] = useState<string | undefined>();
  const [detailInitial, setDetailInitial] = useState<TxnDraft>({});
  const detailedEdited = useRef(false);
  const [error, setError] = useState("");
  const action = useSheetAction(onClose);
  const saving = action.busy;

  useEffect(() => {
    if (!open || mode !== "quick") return undefined;
    const t = window.setTimeout(
      () => inputRef.current?.focus({ preventScroll: true }),
      FOCUS_DELAY_MS,
    );
    return () => window.clearTimeout(t);
  }, [open, mode]);

  const today = useToday();
  const trimmed = text.trim();
  const parsed = useMemo(() => {
    if (!trimmed) return null;
    const p = parseQuickTxn(trimmed, type, today);
    return pickedCat && catsFor(type).includes(pickedCat) ? { ...p, cat: pickedCat } : p;
  }, [trimmed, type, pickedCat, today]);
  const frequent = useMemo(() => frequentRecords(all, type), [all, type]);

  const save = (draft: TxnDraft) => {
    setError("");
    return action.run(
      () => upsert(draft),
      draft.type === "in" ? "수입을 기록했어요" : "지출을 기록했어요",
      SAVE_FAILED,
    );
  };

  const saveQuick = () => {
    if (!parsed || parsed.dateError) return;
    if (txnAmountError(parsed.amount)) {
      setError(txnAmountError(parsed.amount));
      return;
    }
    void save(quickToDraft(parsed, type));
  };

  const openDetailed = () => {
    // 지금까지 해석한 값을 그대로 넘겨 이어서 고친다.
    setDetailInitial(parsed
      ? { ...quickToDraft(parsed, type), label: parsed.fallbackLabel ? "" : parsed.label }
      : { type });
    setError("");
    setMode("detailed");
  };

  const leaveDetailed = () => {
    if (detailedEdited.current &&
      !window.confirm("자세히 입력에서 변경한 내용을 지울까요?")) return;
    detailedEdited.current = false;
    action.clearError();
    setError("");
    setMode("quick");
  };

  const close = () => {
    if (saving) return;
    if ((detailedEdited.current || text.trim()) &&
      !window.confirm("저장하지 않은 거래 기록을 지울까요?")) return;
    action.close();
  };

  const pickFrequent = (r: FrequentRecord) => {
    setText(`${r.label} ${r.amount.toLocaleString("ko-KR")}`);
    setPickedCat(r.cat);
    setError("");
    inputRef.current?.focus({ preventScroll: true });
  };

  if (mode === "detailed") {
    return (
      <Sheet
        open={open}
        onClose={close}
        title="자세히 입력"
        description="날짜·시간·메모까지 적을 수 있어요"
        error={error || action.error}
        footer={
          <>
            <Button size="lg" disabled={saving} onClick={leaveDetailed}>
              <Icon name="chevronLeft" size={16} />
              빠른 기록
            </Button>
            <Button
              type="submit"
              form={formId}
              variant="primary"
              size="lg"
              className={f.grow}
              disabled={saving}
            >
              {saving ? "저장 중…" : "저장"}
            </Button>
          </>
        }
      >
        <TxnForm
          id={formId}
          initial={detailInitial}
          onSubmit={(d) => void save(d)}
          onEdit={() => { detailedEdited.current = true; }}
        />
      </Sheet>
    );
  }

  return (
    <Sheet
      open={open}
      onClose={close}
      title="빠른 기록"
      description="한 줄로 적으면 날짜와 금액, 분류를 알아서 채워요"
      error={parsed?.dateError || error || action.error}
      footer={
        <>
          <Button size="lg" disabled={saving} onClick={openDetailed}>
            자세히 입력
          </Button>
          <Button
            variant="primary"
            size="lg"
            className={f.grow}
            disabled={!parsed || !!parsed.dateError || saving}
            onClick={saveQuick}
          >
            {saving ? "저장 중…" : "저장"}
          </Button>
        </>
      }
    >
      <form
        className={f.form}
        onSubmit={(e) => {
          e.preventDefault();
          saveQuick();
        }}
      >
        <TxnTypeSelector
          size="lg"
          value={type}
          onChange={(v) => {
            setType(v);
            setPickedCat(undefined);
            setError("");
          }}
        />

        <Field label="한 줄 기록" hideLabel>
          <input
            ref={inputRef}
            value={text}
            autoComplete="off"
            enterKeyHint="done"
            placeholder={type === "in" ? "예: 월급 320만" : "예: 점심 9500"}
            onChange={(e) => {
              setText(e.target.value);
              setPickedCat(undefined);
              if (error) setError("");
            }}
          />
        </Field>

        <section className={styles.result} aria-live="polite" aria-label="해석 결과">
          {parsed ? (
            <>
              <p className={styles.resultAmount}>
                <Amount value={parsed.amount} type={type} size="2xl" />
              </p>
              <p className={styles.resultLabel}>{parsed.label}</p>
              <div className={styles.resultTags}>
                <Badge tone="highlight">{parsed.cat}</Badge>
                <Badge>{parsed.dayLabel}</Badge>
              </div>
            </>
          ) : (
            <p className={f.hint}>
              어제 커피 4,500 · 3월 2일 점심 1.2만 · 3/2 택시 9500
            </p>
          )}
        </section>

        {frequent.length > 0 && (
          <div className={f.group} role="group" aria-labelledby={`${formId}-freq`}>
            <span id={`${formId}-freq`} className={f.groupLabel}>
              자주 쓰는 기록
            </span>
            <div className={f.chipsScroll}>
              {frequent.map((r) => (
                <Chip key={`${r.label}-${r.cat ?? ""}`} onClick={() => pickFrequent(r)}>
                  {r.label} {r.amount.toLocaleString("ko-KR")}
                </Chip>
              ))}
            </div>
          </div>
        )}
      </form>
    </Sheet>
  );
}
