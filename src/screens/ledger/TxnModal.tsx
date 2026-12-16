import { useId, useState } from "react";
import { Icon } from "@/components/Icon";
import { Modal } from "@/components/Modal";
import { Button, Chip, Field, MINUS_SIGN, Segmented } from "@/components/ui";
import { toLocalYmd } from "@/lib/date";
import type { TxnDraft } from "@/types";
import form from "@/components/ModalForm.module.css";
import styles from "./TxnModal.module.css";

type TxnKind = "in" | "out";

const OUT_CATS = ["식비", "주거", "교통", "쇼핑", "여가", "건강", "구독", "기타"];
const IN_CATS = ["월급", "보너스", "부수입", "환급", "기타"];

const TYPE_OPTIONS = [
  { value: "out", label: "지출" },
  { value: "in", label: "수입" },
] as const;

/** 지출은 "−₩", 수입은 "+₩" (U+2212). */
const signedWon = (type: TxnKind, value: number) =>
  `${type === "out" ? MINUS_SIGN : "+"}₩${value.toLocaleString("ko-KR")}`;

// ─────────────────────────────────────────────
// Helper — natural-language quick parse
// ─────────────────────────────────────────────
function parseTxn(input: string, type: TxnKind) {
  const list = type === "in" ? IN_CATS : OUT_CATS;
  const cat =
    list.find((c) => input.includes(c)) || (type === "in" ? "월급" : "기타");
  // 콤마 구분자 제거 후 숫자+단위 매칭. memo 추출도 같은 normalized 본문 기준.
  const normalized = input.replace(/,/g, "");
  const num = normalized.match(/(\d+(?:\.\d+)?)([kw만천]?)/i);
  let amount = 0;
  let amountToken = "";
  if (num) {
    let v = parseFloat(num[1]);
    const unit = num[2].toLowerCase();
    if (unit === "k" || unit === "천") v *= 1000;
    if (unit === "w" || unit === "만") v *= 10000;
    amount = Math.round(v);
    amountToken = num[0];
  }
  const memo =
    normalized
      .replace(amountToken, "")
      .replace(cat, "")
      .replace(/\s+/g, " ")
      .trim() || "—";
  return { amount, cat, memo };
}

// ============================================================
// TXN MODAL — 빠른 기록(한 줄) · 기록 폼(추가·수정 공용)
// ============================================================
// 결제 수단은 저장되는 필드가 아니라서 입력받지 않는다.
export interface TxnModalProps {
  onClose: () => void;
  /** 있으면 폼으로 연다. id 가 없으면(복제) 새 기록으로 저장된다. */
  editing?: TxnDraft;
  onDelete?: (txn: TxnDraft) => void;
  onSave?: (txn: TxnDraft) => void;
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
  const fromQuick = !editing;
  return (
    <Modal label="거래" open={true} onClose={onClose}>
      {draft ? (
        <TxnForm
          onClose={onClose}
          draft={draft}
          onDelete={onDelete}
          onSave={onSave}
          onBack={fromQuick ? () => setDraft(null) : undefined}
        />
      ) : (
        <TxnQuick
          onClose={onClose}
          onSave={onSave}
          initialText={quickText}
          onDetailed={(next, text) => {
            setQuickText(text);
            setDraft(next);
          }}
        />
      )}
    </Modal>
  );
}

function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" className="modal-close" onClick={onClose} aria-label="닫기">
      <Icon name="x" size={16} />
    </button>
  );
}

const nowHm = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

// ─────────────────────────────────────────────
// 기록 폼 — 추가 · 수정 공용
// ─────────────────────────────────────────────
function TxnForm({
  onClose,
  draft,
  onDelete,
  onSave,
  onBack,
}: {
  onClose: () => void;
  draft: TxnDraft;
  onDelete?: (txn: TxnDraft) => void;
  onSave?: (txn: TxnDraft) => void;
  /** 빠른 기록에서 넘어왔을 때만 — 되돌아가는 버튼을 보인다. */
  onBack?: () => void;
}) {
  const formId = useId();
  const isExisting = draft.id != null;
  const [type, setType] = useState<TxnKind>(draft.type === "in" ? "in" : "out");
  // 숫자만 들고 있고, 화면에는 천 단위 쉼표를 붙여 보여 준다.
  const [amt, setAmt] = useState(draft.amount ? String(Math.abs(draft.amount)) : "");
  const [cat, setCat] = useState(draft.cat || (draft.type === "in" ? IN_CATS[0] : OUT_CATS[0]));
  const [label, setLabel] = useState(draft.label || "");
  const [note, setNote] = useState(draft.note || "");
  const [date, setDate] = useState(draft.date || toLocalYmd(new Date()));
  // 기존 기록은 원래 값 유지 — 시간 없는 기록에 시간이 몰래 붙으면 안 된다.
  const [time, setTime] = useState(draft.time || (isExisting ? "" : nowHm()));
  const [showNote, setShowNote] = useState(!!draft.note);
  const [confirmDel, setConfirmDel] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const list = type === "in" ? IN_CATS : OUT_CATS;
  const numeric = parseInt(amt, 10) || 0;
  const amountError = submitted && numeric <= 0 ? "금액을 적어 주세요." : "";

  // 지출 ↔ 수입을 바꾸면 분류 목록도 바뀐다 — 없는 분류가 남지 않게 첫 항목으로.
  const changeType = (next: TxnKind) => {
    setType(next);
    const nextList = next === "in" ? IN_CATS : OUT_CATS;
    if (!nextList.includes(cat)) setCat(nextList[0]);
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (numeric <= 0) return;
    onSave?.({
      ...draft,
      type,
      amount: type === "out" ? -numeric : numeric,
      cat,
      // 내용을 비우면 분류 이름으로 저장한다(빠른 기록과 같은 규칙).
      label: label.trim() || cat,
      note: note.trim(),
      date,
      time: time || undefined,
    });
    onClose();
  };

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
        <CloseButton onClose={onClose} />
      </div>

      <form id={formId} className={`modal-body ${form.form}`} onSubmit={save} noValidate>
        <Segmented
          aria-label="유형"
          block
          value={type}
          onChange={changeType}
          options={TYPE_OPTIONS}
        />

        <Field label="금액" error={amountError} trailing="원">
          <input
            className={`${styles.amountInput} ${type === "in" ? styles.in : ""}`}
            inputMode="numeric"
            autoComplete="off"
            placeholder="0"
            value={amt ? Number(amt).toLocaleString("ko-KR") : ""}
            onChange={(e) => setAmt(e.target.value.replace(/\D/g, "").slice(0, 12))}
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

        <div className={form.group}>
          <span id={`${formId}-cat`} className={form.cap}>
            분류
          </span>
          <div className={form.chipRow} role="group" aria-labelledby={`${formId}-cat`}>
            {list.map((c) => (
              <Chip key={c} size="sm" selected={cat === c} onClick={() => setCat(c)}>
                {c}
              </Chip>
            ))}
          </div>
        </div>

        <div className={styles.when}>
          <Field label="날짜">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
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
      </form>

      <div className="modal-foot edit">
        {confirmDel ? (
          <>
            <span className="del-confirm-label">정말 삭제할까요?</span>
            <Button onClick={() => setConfirmDel(false)}>아니요</Button>
            <Button
              variant="danger"
              onClick={() => {
                onDelete?.(draft);
                onClose();
              }}
            >
              네, 삭제
            </Button>
          </>
        ) : (
          <>
            {isExisting && (
              <Button variant="ghost" className={form.del} onClick={() => setConfirmDel(true)}>
                <Icon name="trash" size={14} /> 삭제
              </Button>
            )}
            {onBack && (
              <Button variant="ghost" onClick={onBack}>
                한 줄로 적기
              </Button>
            )}
            <div className={form.spacer} />
            <Button onClick={onClose}>취소</Button>
            <Button variant="primary" type="submit" form={formId}>
              {isExisting ? "저장하기" : "추가하기"}
            </Button>
          </>
        )}
      </div>
    </>
  );
}

// ─────────────────────────────────────────────
// 빠른 기록
// ─────────────────────────────────────────────
const RECENT_SUGGEST: Record<TxnKind, string[]> = {
  in: ["월급 3,200,000", "환급 12,000"],
  out: ["커피 4500", "점심 9000", "교통 1500", "빵 5000"],
};

function TxnQuick({
  onClose,
  onSave,
  onDetailed,
  initialText,
}: {
  onClose: () => void;
  onSave?: (txn: TxnDraft) => void;
  /** 자세히 입력 — 지금까지 해석한 내용과 적던 한 줄을 넘긴다. */
  onDetailed: (draft: TxnDraft, text: string) => void;
  initialText?: string;
}) {
  const [type, setType] = useState<TxnKind>("out");
  const [val, setVal] = useState<string>(initialText ?? "");
  const parsed = parseTxn(val, type);

  // 금액이 읽혀야 저장할 수 있다 — "점심"만 적고 0원이 저장되는 일을 막는다.
  const canSave = !!val.trim() && parsed.amount > 0;

  const save = () => {
    if (!canSave) return;
    onSave?.({
      type,
      amount: type === "out" ? -parsed.amount : parsed.amount,
      cat: parsed.cat,
      label: parsed.memo === "—" ? parsed.cat : parsed.memo,
      date: toLocalYmd(new Date()),
    });
    onClose();
  };

  const openForm = () =>
    onDetailed(
      val.trim()
        ? {
            type,
            amount: type === "out" ? -parsed.amount : parsed.amount,
            cat: parsed.cat,
            label: parsed.memo === "—" ? "" : parsed.memo,
          }
        : { type },
      val,
    );

  return (
    <>
      <div className="modal-head">
        <div>
          <h3>빠른 기록</h3>
          <small>한 줄로 적으면 금액과 분류를 알아서 채워요</small>
        </div>
        <CloseButton onClose={onClose} />
      </div>
      <div className="modal-body" style={{ gap: 16 }}>
        <Segmented
          aria-label="유형"
          block
          value={type}
          onChange={setType}
          options={TYPE_OPTIONS}
        />

        <input
          className="big-input"
          aria-label="한 줄 기록"
          value={val}
          onChange={(e) => setVal(e.target.value)}
          placeholder={
            type === "in" ? "예: 월급 3200000" : "예: 점심 8000 식비"
          }
          autoFocus
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) save();
          }}
        />

        {val.trim() && (
          <div className="parsed-preview">
            <span className={"pp-amount " + type}>
              {signedWon(type, parsed.amount)}
            </span>
            <span className="parsed-chip">{parsed.cat}</span>
            <span className={styles.parsedMemo}>{parsed.memo}</span>
            <span className={styles.parsedDate}>오늘</span>
          </div>
        )}

        <div>
          <div className="qs-label" id="txn-quick-recent">
            자주 쓴 항목
          </div>
          <div
            className={form.chipRow}
            role="group"
            aria-labelledby="txn-quick-recent"
          >
            {RECENT_SUGGEST[type].map((label) => (
              <Chip key={label} size="sm" onClick={() => setVal(label)}>
                {label}
              </Chip>
            ))}
          </div>
        </div>

        <div className="quick-tip">
          <code>8000 점심</code> · <code>커피 4.5k</code> ·{" "}
          <code>+50000 월급</code>
        </div>
      </div>
      <div className="modal-foot">
        <Button variant="ghost" onClick={openForm}>
          자세히 입력
        </Button>
        <div className={form.spacer} />
        <Button variant="primary" onClick={save} disabled={!canSave}>
          저장
        </Button>
      </div>
    </>
  );
}
