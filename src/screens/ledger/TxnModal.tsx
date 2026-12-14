import { useState } from "react";
import { Icon } from "@/components/Icon";
import { Modal } from "@/components/Modal";
import { Chip, MINUS_SIGN, Segmented } from "@/components/ui";
import { toLocalYmd } from "@/lib/date";
import type { TxnDraft } from "@/types";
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
// TXN MODAL — 빠른 기록 · 자세히 입력 · 수정
// ============================================================
export interface TxnModalProps {
  onClose: () => void;
  /** 있으면 수정 모드. id 가 없으면(복제) 새 기록으로 저장된다. */
  editing?: TxnDraft;
  onDelete?: (txn: TxnDraft) => void;
  onSave?: (txn: TxnDraft) => void;
  /** 상단 빠른 기록 입력에서 넘어온 한 줄 (§8.5) */
  initialQuickText?: string;
}

type Mode = "edit" | "quick" | "detailed";

export function TxnModal({
  onClose,
  editing,
  onDelete,
  onSave,
  initialQuickText,
}: TxnModalProps) {
  const [mode, setMode] = useState<Mode>(editing ? "edit" : "quick");
  return (
    <Modal open={true} onClose={onClose}>
      {mode === "edit" && editing && (
        <TxnEdit
          onClose={onClose}
          editing={editing}
          onDelete={onDelete}
          onSave={onSave}
        />
      )}
      {mode === "quick" && (
        <TxnQuick
          onClose={onClose}
          onSave={onSave}
          onDetailed={() => setMode("detailed")}
          initialText={initialQuickText}
        />
      )}
      {mode === "detailed" && (
        <TxnDetailed
          onClose={onClose}
          onSave={onSave}
          onBack={() => setMode("quick")}
        />
      )}
    </Modal>
  );
}

function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      className="icon-btn"
      style={{ width: 32, height: 32 }}
      onClick={onClose}
      aria-label="닫기"
    >
      <Icon name="x" size={16} />
    </button>
  );
}

// ─────────────────────────────────────────────
// 수정
// ─────────────────────────────────────────────
function TxnEdit({
  onClose,
  editing,
  onDelete,
  onSave,
}: {
  onClose: () => void;
  editing: TxnDraft;
  onDelete?: (txn: TxnDraft) => void;
  onSave?: (txn: TxnDraft) => void;
}) {
  const isNew = editing.id == null;
  const [type, setType] = useState<TxnKind>(
    editing.type === "in" ? "in" : "out",
  );
  const [amt, setAmt] = useState(Math.abs(editing.amount || 0).toString());
  const [cat, setCat] = useState(
    editing.cat || (editing.type === "in" ? "월급" : "식비"),
  );
  const [memo, setMemo] = useState(editing.label || "");
  const [note, setNote] = useState(editing.note || "");
  const [date, setDate] = useState(editing.date || toLocalYmd(new Date()));
  const [time, setTime] = useState(editing.time || "12:00");
  const [confirmDel, setConfirmDel] = useState(false);
  const list = type === "in" ? IN_CATS : OUT_CATS;
  const numeric = Math.abs(parseInt(amt, 10) || 0);

  return (
    <>
      <div className="modal-head">
        <div>
          <h3>{isNew ? "기록 추가" : "기록 수정"}</h3>
          <small>
            {isNew
              ? "복사한 내용을 고쳐서 새로 저장해요"
              : "기존 기록의 정보를 바꾸거나 삭제할 수 있어요"}
          </small>
        </div>
        <CloseButton onClose={onClose} />
      </div>
      <div
        className="modal-body"
        style={{ gap: 14, maxHeight: "70vh", overflowY: "auto" }}
      >
        <Segmented
          aria-label="유형"
          block
          value={type}
          onChange={setType}
          options={TYPE_OPTIONS}
        />
        <div
          className={`${styles.amountDisplay} ${
            type === "in" ? styles.in : ""
          }`}
        >
          {signedWon(type, numeric)}
        </div>
        <div className="field">
          <label htmlFor="txn-amount">금액</label>
          <input
            id="txn-amount"
            type="number"
            inputMode="numeric"
            value={amt}
            onChange={(e) => setAmt(e.target.value)}
            autoFocus
          />
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="txn-date">날짜</label>
            <input
              id="txn-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="txn-time">시간</label>
            <input
              id="txn-time"
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </div>
        </div>
        <div className="field">
          <span className="field-cap" id="txn-cat-label">
            분류
          </span>
          <div
            className={styles.chipRow}
            role="group"
            aria-labelledby="txn-cat-label"
          >
            {list.map((c) => (
              <Chip
                key={c}
                size="sm"
                selected={cat === c}
                onClick={() => setCat(c)}
              >
                {c}
              </Chip>
            ))}
          </div>
        </div>
        <div className="field">
          <label htmlFor="txn-memo">내용</label>
          <input
            id="txn-memo"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="txn-note">메모</label>
          <input
            id="txn-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="부가 설명"
          />
        </div>
        <div className="field">
          <label htmlFor="txn-method">결제 수단</label>
          <select id="txn-method" defaultValue="card">
            <option value="card">신용카드 — 신한 1234</option>
            <option value="cash">현금</option>
            <option value="bank">계좌이체 — 카카오뱅크</option>
            <option value="pay">간편결제 — 카카오페이</option>
          </select>
        </div>
      </div>
      <div className="modal-foot edit">
        {confirmDel ? (
          <>
            <span className="del-confirm-label">정말 삭제할까요?</span>
            <button
              type="button"
              className="timer-btn"
              onClick={() => setConfirmDel(false)}
            >
              아니요
            </button>
            <button
              type="button"
              className="timer-btn danger"
              onClick={() => {
                onDelete?.(editing);
                onClose();
              }}
            >
              네, 삭제
            </button>
          </>
        ) : (
          <>
            {!isNew && (
              <button
                type="button"
                className="timer-btn ghost-danger"
                onClick={() => setConfirmDel(true)}
              >
                <Icon name="trash" size={14} /> 삭제
              </button>
            )}
            <div style={{ flex: 1 }} />
            <button type="button" className="timer-btn" onClick={onClose}>
              취소
            </button>
            <button
              type="button"
              className="timer-btn primary"
              onClick={() => {
                onSave?.({
                  ...editing,
                  type,
                  amount: type === "out" ? -numeric : numeric,
                  cat,
                  label: memo,
                  note,
                  date,
                  time,
                });
                onClose();
              }}
            >
              저장하기
            </button>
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
  onDetailed: () => void;
  initialText?: string;
}) {
  const [type, setType] = useState<TxnKind>("out");
  const [val, setVal] = useState<string>(initialText ?? "");
  const parsed = parseTxn(val, type);

  const save = () => {
    if (!val.trim()) return;
    onSave?.({
      type,
      amount: type === "out" ? -parsed.amount : parsed.amount,
      cat: parsed.cat,
      label: parsed.memo === "—" ? parsed.cat : parsed.memo,
      date: toLocalYmd(new Date()),
    });
    onClose();
  };

  return (
    <>
      <div className="modal-head">
        <div>
          <h3>빠른 기록</h3>
          <small>한 줄로 적으면 알아서 분류해드려요</small>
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
            if (e.key === "Enter" && !e.nativeEvent.isComposing && val.trim())
              save();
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
            className={styles.chipRow}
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
        <button type="button" className="timer-btn" onClick={onDetailed}>
          자세히 입력
          <Icon name="chevronRight" size={14} />
        </button>
        <button
          type="button"
          className="timer-btn primary"
          onClick={save}
          disabled={!val.trim()}
        >
          저장 (Enter)
        </button>
      </div>
    </>
  );
}

// ─────────────────────────────────────────────
// 자세히 입력 (3단계)
// ─────────────────────────────────────────────
function TxnDetailed({
  onClose,
  onSave,
  onBack,
}: {
  onClose: () => void;
  onSave?: (txn: TxnDraft) => void;
  onBack: () => void;
}) {
  const [step, setStep] = useState(0);
  const [type, setType] = useState<TxnKind>("out");
  const [amt, setAmt] = useState("0");
  const [cat, setCat] = useState("");
  const [memo, setMemo] = useState("");
  const [date, setDate] = useState(() => toLocalYmd(new Date()));
  const [time, setTime] = useState("12:00");

  const save = () => {
    const numeric = parseInt(amt, 10) || 0;
    if (numeric === 0 || !cat) return;
    onSave?.({
      type,
      amount: type === "out" ? -numeric : numeric,
      cat,
      label: memo || cat,
      date,
      time,
    });
    onClose();
  };
  const cats = type === "in" ? IN_CATS : OUT_CATS;

  const press = (k: string) => {
    if (k === "back") setAmt((a) => a.slice(0, -1) || "0");
    else setAmt((a) => (a === "0" ? k : a + k));
  };

  const next = () => {
    if (step === 0 && amt === "0") return;
    if (step === 1 && !cat) return;
    setStep((s) => Math.min(s + 1, 2));
  };
  const back = () => (step === 0 ? onBack() : setStep((s) => s - 1));
  const numeric = parseInt(amt, 10) || 0;

  return (
    <>
      <div className="modal-head">
        <div>
          <h3>기록 추가</h3>
          <small>
            {step + 1} / 3 단계 ·{" "}
            {step === 0
              ? "금액 입력"
              : step === 1
                ? "분류 선택"
                : "메모 입력"}
          </small>
        </div>
        <CloseButton onClose={onClose} />
      </div>
      <div className="step-progress">
        <div className={"step-pill " + (step >= 0 ? "active" : "")} />
        <div className={"step-pill " + (step >= 1 ? "active" : "")} />
        <div className={"step-pill " + (step >= 2 ? "active" : "")} />
      </div>

      {step === 0 && (
        <div className="step-content">
          <Segmented
            aria-label="유형"
            size="lg"
            block
            value={type}
            onChange={(v) => {
              setType(v);
              setCat("");
            }}
            options={TYPE_OPTIONS}
          />
          <div className="step-num-display">
            <div className="step-num-label">
              얼마를 {type === "in" ? "받았나요" : "썼나요"}?
            </div>
            <div
              className={
                "step-num" + (amt === "0" ? " empty" : "") + " " + type
              }
            >
              {signedWon(type, numeric)}
            </div>
          </div>
          <div className="numpad">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((n) => (
              <button type="button" key={n} onClick={() => press(n)}>
                {n}
              </button>
            ))}
            <button type="button" className="util" onClick={() => press("000")}>
              000
            </button>
            <button type="button" onClick={() => press("0")}>
              0
            </button>
            <button
              type="button"
              className="util"
              aria-label="한 자리 지우기"
              onClick={() => press("back")}
            >
              <Icon name="chevronLeft" size={16} /> 지움
            </button>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="step-content" style={{ paddingBottom: 20 }}>
          <div className="step-num-label" style={{ marginBottom: 16 }}>
            어떤 분류인가요?
          </div>
          <div className="cat-grid">
            {cats.map((c) => (
              <button
                type="button"
                key={c}
                className={"cat-tile" + (cat === c ? " on" : "")}
                aria-pressed={cat === c}
                onClick={() => setCat(c)}
              >
                {c}
              </button>
            ))}
          </div>
          <div className="field" style={{ marginTop: 18 }}>
            <span className="field-cap">날짜 / 시간</span>
            <div className="field-row">
              <input
                type="date"
                aria-label="날짜"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
              <input
                type="time"
                aria-label="시간"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="step-content" style={{ paddingBottom: 20 }}>
          <div className="step-num-label" style={{ marginBottom: 16 }}>
            마지막으로 메모와 결제수단
          </div>
          <div className="field">
            <label htmlFor="txn-step-memo">내용 / 메모</label>
            <input
              id="txn-step-memo"
              placeholder={
                type === "in" ? "예: 11월 급여" : "예: 점심 — 김밥천국"
              }
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              autoFocus
            />
          </div>
          <div className="field" style={{ marginTop: 14 }}>
            <label htmlFor="txn-step-method">결제 수단</label>
            <select id="txn-step-method" defaultValue="card">
              <option value="card">신용카드 — 신한 1234</option>
              <option value="cash">현금</option>
              <option value="bank">계좌이체 — 카카오뱅크</option>
              <option value="pay">간편결제 — 카카오페이</option>
            </select>
          </div>
          <div className="step-summary">
            <div className="ss-row">
              <span>금액</span>
              <b className={type}>{signedWon(type, numeric)}</b>
            </div>
            <div className="ss-row">
              <span>분류</span>
              <b>{cat}</b>
            </div>
          </div>
        </div>
      )}

      <div className="modal-foot">
        <button type="button" className="timer-btn" onClick={back}>
          <Icon name="chevronLeft" size={14} />
          {step === 0 ? "빠른 기록" : "이전"}
        </button>
        {step < 2 ? (
          <button
            type="button"
            className="timer-btn primary"
            onClick={next}
            disabled={(step === 0 && amt === "0") || (step === 1 && !cat)}
          >
            다음
            <Icon name="chevronRight" size={14} />
          </button>
        ) : (
          <button type="button" className="timer-btn primary" onClick={save}>
            저장하기
          </button>
        )}
      </div>
    </>
  );
}
