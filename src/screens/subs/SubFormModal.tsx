import { useId, useState } from "react";
import { billingRule } from "@/lib/subscription-billing";
import { useSubscriptionPrice } from "@/hooks/useSubscriptionPrice";
import { Modal } from "@/components/Modal";
import {
  DELETE_FAILED,
  ModalCloseButton,
  ModalEditActions,
  SAVE_FAILED,
  useModalAction,
} from "@/components/ModalActions";
import { Amount, Chip, Field, Segmented } from "@/components/ui";
import form from "@/components/ModalForm.module.css";
import {
  subscriptionCategoryOptions,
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
  const { amount: priceNum, formatted, error: invalidPrice, setPrice } = useSubscriptionPrice(sub?.price);
  const [cycle, setCycle] = useState<SubCycle>(sub?.cycle ?? "월");
  const billing = sub && billingRule(sub);
  const [day, setDay] = useState(billing?.day ?? today.getDate());
  const [month, setMonth] = useState(billing?.month ?? today.getMonth() + 1);
  const [cat, setCat] = useState(sub?.cat ?? "기타");
  const [status, setStatus] = useState<SubStatus>(sub?.status ?? "active");
  const [confirmDel, setConfirmDel] = useState(false);
  const action = useModalAction(onClose);
  const [submitted, setSubmitted] = useState(false);

  const nameError = submitted && !name.trim() ? "서비스 이름을 적어 주세요." : "";
  const priceError = submitted ? invalidPrice : "";
  const yearly = cycle === "월" ? priceNum * 12 : priceNum;
  const billingHint = day <= 28
    ? undefined
    : cycle === "월"
      ? `${day}일이 없는 달은 건너뛰어요.`
      : "선택한 날짜가 없는 해에는 해당 월 말일에 결제돼요.";

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault();
    if (action.busy || confirmDel) return;
    setSubmitted(true);
    const trimmed = name.trim();
    if (!trimmed || invalidPrice) return;
    void action.run(() => upsert({
      ...sub,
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
      started: sub?.started ?? `${today.getFullYear()}.${pad2(today.getMonth() + 1)}`,
    }), SAVE_FAILED);
  };

  const handleDelete = sub
    ? () => void action.run(() => remove(sub.id), DELETE_FAILED)
    : undefined;

  return (
    <Modal label="구독" onClose={action.close}>
      <div className="modal-head">
        <div>
          <h3>{isNew ? "구독 추가" : "구독 수정"}</h3>
          <small>
            {isNew
              ? "매달·매년 빠져나가는 결제를 적어 두세요"
              : "금액이나 결제일을 바꾸거나 삭제할 수 있어요"}
          </small>
        </div>
        <ModalCloseButton action={action} />
      </div>

      <form
        id={formId}
        className={`modal-body ${form.form}`}
        onSubmit={handleSave}
        noValidate
      >
        <fieldset className={form.fields} disabled={action.busy}>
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
                value={formatted}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0"
                className={styles.num}
              />
            </Field>
            <div className={form.group}>
              <span id={`${formId}-cycle`} className={form.cap}>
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

          <div className={form.group}>
            <span id={`${formId}-cat`} className={form.cap}>
              카테고리
            </span>
            <div
              className={form.chipRow}
              role="group"
              aria-labelledby={`${formId}-cat`}
            >
              {subscriptionCategoryOptions(cat).map((c) => (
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
            <div className={form.group}>
              <span id={`${formId}-status`} className={form.cap}>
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

          {!invalidPrice && (
            <p className={styles.summary}>
              1년이면 <Amount value={yearly} />
              {cycle === "월" && <> · 매월 <Amount value={priceNum} /></>}
            </p>
          )}
        </fieldset>
      </form>

      <ModalEditActions
        action={action}
        formId={formId}
        isExisting={!isNew}
        confirmDelete={confirmDel}
        setConfirmDelete={setConfirmDel}
        onDelete={handleDelete}
      />
    </Modal>
  );
}
