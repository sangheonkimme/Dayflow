import { useId, useState } from "react";
import { Icon } from "@/components/Icon";
import { Modal } from "@/components/Modal";
import { Button, Chip, Field, Segmented } from "@/components/ui";
import { formatWon } from "@/lib/format";
import {
  SUB_CATEGORY_OPTIONS,
  billingMonth,
  subscriptionColor,
  useSubscriptions,
} from "@/data/subscriptions";
import type { SubCycle, SubStatus, Subscription } from "@/types";
import styles from "./SubFormModal.module.css";

// ============================================================
// 구독 추가 · 수정 모달
// ============================================================
// sub 가 없으면 추가, 있으면 수정. 저장·삭제는 useSubscriptions 의 upsert/remove 로
// 바로 반영한다. 색은 카테고리를 따라가므로 따로 고르지 않는다.

const CYCLE_OPTIONS: { value: SubCycle; label: string }[] = [
  { value: "월", label: "매월" },
  { value: "년", label: "매년" },
];
const STATUS_OPTIONS: { value: SubStatus; label: string }[] = [
  { value: "active", label: "사용 중" },
  { value: "paused", label: "일시정지" },
];
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);
const pad2 = (n: number) => String(n).padStart(2, "0");

export interface SubFormModalProps {
  /** 수정할 구독. 없으면 새로 추가한다. */
  sub?: Subscription | null;
  onClose: () => void;
}

export function SubFormModal({ sub, onClose }: SubFormModalProps) {
  const isNew = !sub;
  const { upsert, remove } = useSubscriptions();
  const today = new Date();
  const formId = useId();

  const [name, setName] = useState(sub?.name ?? "");
  const [price, setPrice] = useState(sub ? String(sub.price) : "");
  const [cycle, setCycle] = useState<SubCycle>(sub?.cycle ?? "월");
  const [day, setDay] = useState(sub?.day ?? today.getDate());
  const [month, setMonth] = useState(
    (sub && billingMonth(sub)) ?? today.getMonth() + 1,
  );
  const [cat, setCat] = useState(sub?.cat ?? "기타");
  const [status, setStatus] = useState<SubStatus>(sub?.status ?? "active");
  const [confirmDel, setConfirmDel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [failed, setFailed] = useState<"save" | "delete" | null>(null);

  const priceNum = Number(price.replace(/[^0-9]/g, "")) || 0;
  const nameError = submitted && !name.trim() ? "서비스 이름을 적어 주세요." : "";
  const priceError = submitted && priceNum <= 0 ? "금액을 적어 주세요." : "";
  const yearly = cycle === "월" ? priceNum * 12 : priceNum;
  const billingHint = day <= 28
    ? undefined
    : cycle === "월"
      ? `${day}일이 없는 달은 건너뛰어요.`
      : "선택한 날짜가 없는 해에는 해당 월 말일에 결제돼요.";

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    const trimmed = name.trim();
    if (!trimmed || priceNum <= 0 || busy) return;
    setBusy(true);
    setFailed(null);
    try {
      await upsert({
        ...(sub ?? {}),
        name: trimmed,
        price: priceNum,
        cycle,
        day,
        next: cycle === "년" ? `${pad2(month)}.${pad2(day)}` : undefined,
        cat,
        // 색·머리글자는 카테고리와 이름을 따라간다.
        color: undefined,
        initial: undefined,
        status,
        started:
          sub?.started ?? `${today.getFullYear()}.${pad2(today.getMonth() + 1)}`,
      });
      onClose();
    } catch {
      setFailed("save");
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!sub || busy) return;
    setBusy(true);
    setFailed(null);
    try {
      await remove(sub.id);
      onClose();
    } catch {
      setFailed("delete");
      setBusy(false);
    }
  };

  return (
    <Modal label="구독" open onClose={busy ? undefined : onClose}>
      <div className="modal-head">
        <div>
          <h3>{isNew ? "구독 추가" : "구독 수정"}</h3>
          <small>
            {isNew
              ? "매달·매년 빠져나가는 결제를 적어 두세요"
              : "금액이나 결제일을 바꾸거나 삭제할 수 있어요"}
          </small>
        </div>
        <button
          type="button"
          className="modal-close"
          aria-label="닫기"
          onClick={onClose}
          disabled={busy}
        >
          <Icon name="x" size={16} />
        </button>
      </div>

      <form
        id={formId}
        className={`modal-body ${styles.body}`}
        onSubmit={handleSave}
        noValidate
      >
        <Field label="서비스 이름" error={nameError}>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="예: 넷플릭스"
            maxLength={40}
            autoComplete="off"
            // 모달 첫 입력 — 열자마자 바로 적을 수 있게 한다.
            autoFocus={isNew}
          />
        </Field>

        <div className={styles.row}>
          <Field label="금액" error={priceError} trailing="원">
            <input
              inputMode="numeric"
              value={priceNum ? priceNum.toLocaleString("ko-KR") : ""}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="0"
              className={styles.num}
            />
          </Field>
          <div className={styles.group}>
            <span id={`${formId}-cycle`} className={styles.cap}>
              결제 주기
            </span>
            <Segmented
              aria-labelledby={`${formId}-cycle`}
              options={CYCLE_OPTIONS}
              value={cycle}
              onChange={setCycle}
              block
            />
          </div>
        </div>

        <div className={styles.row}>
          {cycle === "년" && (
            <Field label="결제 월">
              <select
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
              >
                {MONTHS.map((m) => (
                  <option key={m} value={m}>
                    {m}월
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="결제일" hint={billingHint}>
            <select value={day} onChange={(e) => setDay(Number(e.target.value))}>
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  {d}일
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className={styles.group}>
          <span id={`${formId}-cat`} className={styles.cap}>
            카테고리
          </span>
          <div
            className={styles.chips}
            role="group"
            aria-labelledby={`${formId}-cat`}
          >
            {SUB_CATEGORY_OPTIONS.map((c) => (
              <Chip
                key={c.id}
                size="sm"
                selected={cat === c.id}
                onClick={() => setCat(c.id)}
              >
                <span
                  className={styles.dot}
                  style={{ background: subscriptionColor({ cat: c.id }) }}
                  aria-hidden="true"
                />
                {c.label}
              </Chip>
            ))}
          </div>
        </div>

        {!isNew && (
          <div className={styles.group}>
            <span id={`${formId}-status`} className={styles.cap}>
              상태
            </span>
            <Segmented
              aria-labelledby={`${formId}-status`}
              options={STATUS_OPTIONS}
              value={status}
              onChange={setStatus}
            />
            {status === "paused" && (
              <p className={styles.note}>
                합계에서 빠지고 목록에는 남아요. 해지했다면 삭제해 주세요.
              </p>
            )}
          </div>
        )}

        {priceNum > 0 && (
          <p className={styles.summary}>
            1년이면 <b>{formatWon(yearly)}</b>
            {cycle === "월" && <> · 매월 {formatWon(priceNum)}</>}
          </p>
        )}

        {failed && (
          <p className={styles.fail} role="alert">
            {failed === "save"
              ? "저장하지 못했어요. 잠시 후 다시 시도해 주세요."
              : "삭제하지 못했어요. 잠시 후 다시 시도해 주세요."}
          </p>
        )}
      </form>

      <div className="modal-foot edit">
        {confirmDel ? (
          <>
            <span className="del-confirm-label">정말 삭제할까요?</span>
            <Button onClick={() => setConfirmDel(false)} disabled={busy}>
              아니요
            </Button>
            <Button variant="danger" onClick={handleDelete} disabled={busy}>
              네, 삭제
            </Button>
          </>
        ) : (
          <>
            {!isNew && (
              <Button
                variant="ghost"
                className={styles.del}
                onClick={() => setConfirmDel(true)}
                disabled={busy}
              >
                <Icon name="trash" size={14} /> 삭제
              </Button>
            )}
            <div className={styles.spacer} />
            <Button onClick={onClose} disabled={busy}>
              취소
            </Button>
            <Button variant="primary" type="submit" form={formId} disabled={busy}>
              {busy ? "저장 중…" : isNew ? "추가하기" : "저장하기"}
            </Button>
          </>
        )}
      </div>
    </Modal>
  );
}
