import { useQuickTxn } from "@/hooks/useQuickTxn";
import { useTransactions } from "@/data/transactions";
import { useId, useState } from "react";
import { TxnTypeSelector } from "@/components/TxnTypeSelector";
import { Icon } from "@/components/Icon";
import { Modal } from "@/components/Modal";
import {
  DELETE_FAILED,
  ModalActionError,
  ModalCloseButton,
  ModalEditActions,
  SAVE_FAILED,
  useModalAction,
  type ModalAction,
} from "@/components/ModalActions";
import { Button, Chip, Field, Amount } from "@/components/ui";
import { useTxnForm } from "@/hooks/useTxnForm";
import { quickToDraft, txnAmountError } from "@/lib/txn-parse";
import type { TxnDraft, TxnType } from "@/types";
import form from "@/components/ModalForm.module.css";
import styles from "./TxnModal.module.css";

// ============================================================
// TXN MODAL — 빠른 기록(한 줄) · 기록 폼(추가·수정 공용)
// ============================================================
// 결제 수단은 저장되는 필드가 아니라서 입력받지 않는다.
export interface TxnModalProps {
  onClose: () => void;
  /** 있으면 폼으로 연다. id 가 없으면(복제) 새 기록으로 저장된다. */
  editing?: TxnDraft;
  onDelete?: (txn: TxnDraft) => Promise<unknown>;
  onSave: (txn: TxnDraft) => Promise<unknown>;
  /** 상단 빠른 기록 입력에서 넘어온 한 줄 (§8.5) */
  initialQuickText?: string;
}

export function TxnModal({
  onClose,
  editing,
  onDelete,
  onSave,
  initialQuickText,
}: TxnModalProps) {
  // 빠른 기록에서 "자세히 입력"으로 넘어올 때 해석한 내용을 들고 온다.
  const [draft, setDraft] = useState<TxnDraft | null>(editing ?? null);
  // 폼에서 되돌아왔을 때 적던 한 줄이 남아 있게 한다.
  const [quickText, setQuickText] = useState(initialQuickText ?? "");
  const [quickType, setQuickType] = useState<TxnType>("out");
  const fromQuick = !editing;
  const action = useModalAction(onClose);
  return (
    <Modal label="거래" onClose={action.close}>
      {draft ? (
        <TxnForm
          action={action}
          draft={draft}
          onDelete={onDelete}
          onSave={onSave}
          onBack={fromQuick ? () => {
            action.clearError();
            setDraft(null);
          } : undefined}
        />
      ) : (
        <TxnQuick
          action={action}
          onSave={onSave}
          initialText={quickText}
          type={quickType}
          onTypeChange={setQuickType}
          onDetailed={(next, text) => {
            action.clearError();
            setQuickText(text);
            setDraft(next);
          }}
        />
      )}
    </Modal>
  );
}

// ─────────────────────────────────────────────
// 기록 폼 — 추가 · 수정 공용
// ─────────────────────────────────────────────
function TxnForm({
  action,
  draft,
  onDelete,
  onSave,
  onBack,
}: {
  action: ModalAction;
  draft: TxnDraft;
  onDelete: TxnModalProps["onDelete"];
  onSave: TxnModalProps["onSave"];
  /** 빠른 기록에서 넘어왔을 때만 — 되돌아가는 버튼을 보인다. */
  onBack?: () => void;
}) {
  const formId = useId();
  const isExisting = draft.id != null;
  const [confirmDel, setConfirmDel] = useState(false);
  const {
    type, changeType, cats, cat, setCat, label, setLabel,
    counterparty, setCounterparty, note, setNote,
    date, setDate, time, setTime, amount, setAmount, amountError, dateError, submit,
  } = useTxnForm(draft, (next) => {
    if (!confirmDel && !action.busy) void action.run(() => onSave(next), SAVE_FAILED);
  });
  const [showNote, setShowNote] = useState(!!note);

  const deleteTxn = isExisting && onDelete
    ? () => void action.run(() => onDelete(draft), DELETE_FAILED)
    : undefined;

  return (
    <>
      <div className="modal-head">
        <div>
          <h3>{isExisting ? "기록 수정" : "기록 추가"}</h3>
          <small>
            {isExisting
              ? "내용을 바꾸거나 삭제할 수 있어요"
              : onBack
                ? "금액만 적어도 저장돼요"
                : "복사한 내용을 고쳐서 새로 저장해요"}
          </small>
        </div>
        <ModalCloseButton action={action} />
      </div>

      <form id={formId} className={`modal-body ${form.form}`} onSubmit={submit} noValidate>
        <fieldset className={form.fields} disabled={action.busy}>
          <TxnTypeSelector
            value={type}
            onChange={changeType}
          />

          <Field label="금액" error={amountError} trailing="원">
            <input
              className={`${styles.amountInput} ${type === "in" ? styles.in : ""}`}
              inputMode="numeric"
              autoComplete="off"
              placeholder="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              autoFocus
            />
          </Field>

          <Field label="내용">
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={type === "in" ? "예: 12월 월급" : "예: 점심, 스타벅스"}
              maxLength={60}
              autoComplete="off"
            />
          </Field>

          <Field label={type === "in" ? "입금자" : "받는 분"}>
            <input
              value={counterparty}
              onChange={(e) => setCounterparty(e.target.value)}
              placeholder="이름 또는 업체명 (선택)"
              autoComplete="off"
            />
          </Field>

          <div className={form.group}>
            <span id={`${formId}-cat`} className={form.cap}>
              분류
            </span>
            <div className={form.chipRow} role="group" aria-labelledby={`${formId}-cat`}>
              {cats.map((c) => (
                <Chip key={c} size="sm" selected={cat === c} onClick={() => setCat(c)}>
                  {c}
                </Chip>
              ))}
            </div>
          </div>

          <div className={styles.when}>
            <Field label="날짜" error={dateError}>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            </Field>
            <Field label="시간">
              <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </Field>
          </div>

          {showNote ? (
            <Field label="메모">
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="덧붙일 설명"
                maxLength={120}
              />
            </Field>
          ) : (
            <button type="button" className={form.more} onClick={() => setShowNote(true)}>
              <Icon name="plus" size={14} /> 메모 적기
            </button>
          )}
        </fieldset>
      </form>

      <ModalEditActions
        action={action}
        formId={formId}
        isExisting={isExisting}
        confirmDelete={confirmDel}
        setConfirmDelete={setConfirmDel}
        onDelete={deleteTxn}
        onBack={onBack}
      />
    </>
  );
}

// ─────────────────────────────────────────────
// 빠른 기록
// ─────────────────────────────────────────────
const QUICK_EXAMPLES: Record<TxnType, string[]> = {
  in: ["월급 3,200,000", "환급 12,000"],
  out: ["커피 4500", "점심 9000", "교통 1500", "빵 5000"],
};

function TxnQuick({
  action,
  onSave,
  onDetailed,
  initialText,
  type,
  onTypeChange,
}: {
  action: ModalAction;
  onSave: TxnModalProps["onSave"];
  /** 자세히 입력 — 지금까지 해석한 내용과 적던 한 줄을 넘긴다. */
  onDetailed: (draft: TxnDraft, text: string) => void;
  initialText?: string;
  type: TxnType;
  onTypeChange: (type: TxnType) => void;
}) {
  const { all } = useTransactions();
  const { text: val, parsed, frequent, edit, pick } = useQuickTxn(all, type, initialText);

  // 금액이 읽혀야 저장할 수 있다 — "점심"만 적고 0원이 저장되는 일을 막는다.
  const canSave = parsed != null && !parsed.dateError && !txnAmountError(parsed.amount);

  const save = () => {
    if (!canSave) return;
    void action.run(() => onSave(quickToDraft(parsed, type)), SAVE_FAILED);
  };

  const openForm = () =>
    onDetailed(
      parsed
        ? {
            ...quickToDraft(parsed, type),
            label: parsed.fallbackLabel ? "" : parsed.label,
          }
        : { type },
      val,
    );

  return (
    <>
      <div className="modal-head">
        <div>
          <h3>빠른 기록</h3>
          <small>한 줄로 적으면 날짜와 금액, 분류를 알아서 채워요</small>
        </div>
        <ModalCloseButton action={action} />
      </div>
      <div className="modal-body" style={{ gap: 16 }}>
        <TxnTypeSelector
          value={type}
          onChange={(next) => { edit(val); onTypeChange(next); }}
          disabled={action.busy}
        />

        <input
          className="big-input"
          aria-label="한 줄 기록"
          value={val}
          onChange={(e) => edit(e.target.value)}
          placeholder={
            type === "in" ? "예: 월급 3200000" : "예: 점심 8000 식비"
          }
          autoFocus
          disabled={action.busy}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) save();
          }}
        />

        {parsed && (
          <div className="parsed-preview">
            <Amount className={"pp-amount " + type} type={type} value={parsed.amount} />
            <span className="parsed-chip">{parsed.cat}</span>
            <span className={styles.parsedMemo}>{parsed.label}</span>
            <span className={styles.parsedDate}>{parsed.dayLabel}</span>
          </div>
        )}

        <div>
          <div className="qs-label" id="txn-quick-recent">
            {frequent.length ? "자주 쓰는 기록" : "입력 예시"}
          </div>
          <div
            className={form.chipRow}
            role="group"
            aria-labelledby="txn-quick-recent"
          >
            {frequent.length ? frequent.map((record) => (
              <Chip key={JSON.stringify([record.label, record.cat])} size="sm" onClick={() => pick(record)} disabled={action.busy || !!parsed?.dateError}>
                {record.label} {record.amount.toLocaleString("ko-KR")}
              </Chip>
            )) : QUICK_EXAMPLES[type].map((label) => (
              <Chip key={label} size="sm" onClick={() => edit(label)} disabled={action.busy}>
                {label}
              </Chip>
            ))}
          </div>
        </div>

        <div className="quick-tip">
          <code>3/2 점심 8000</code> · <code>3월 2일 커피 4.5k</code> ·{" "}
          <code>어제 택시 12000</code>
        </div>
      </div>
      <ModalActionError message={parsed?.dateError || (parsed?.amount && !canSave ? txnAmountError(parsed.amount) : action.error)} />
      <div className="modal-foot">
        <Button variant="ghost" onClick={openForm} disabled={action.busy}>
          자세히 입력
        </Button>
        <div className={form.spacer} />
        <Button variant="primary" onClick={save} disabled={!canSave || action.busy}>
          {action.busy ? "저장 중…" : "저장"}
        </Button>
      </div>
    </>
  );
}
