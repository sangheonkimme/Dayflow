"use client";
import { useId, useState, type FormEvent, type KeyboardEvent } from "react";
import { Icon } from "@/components/Icon";
import { Button, Chip, Field, Segmented } from "@/components/ui";
import {
  SUB_CATEGORY_OPTIONS,
  billingMonth,
  useSubscriptions,
} from "@/data/subscriptions";
import { Sheet } from "@/screens/mobile/sheets/Sheet";
import { DELETE_FAILED, SAVE_FAILED, useSheetAction } from "@/screens/mobile/sheets/useSheetAction";
import type { SubCycle, SubStatus, Subscription } from "@/types";
import f from "./forms.module.css";

// 정기구독 추가·수정 시트. 저장 → useSubscriptions().upsert({ ...sub, ...변경 }),
// 삭제(해지) → remove(id). 분류는 SUB_CATEGORY_OPTIONS 의 id, 연 결제의 결제 월은 next("MM.DD").

const CYCLE_OPTIONS = [
  { value: "월", label: "매월" },
  { value: "년", label: "매년" },
] as const;

const STATUS_OPTIONS = [
  { value: "active", label: "사용 중" },
  { value: "paused", label: "일시정지" },
] as const;

/** 이름·금액·분류를 한 번에 채우는 바로가기. 금액은 고칠 수 있다. */
const PRESETS: ReadonlyArray<{ name: string; price: number; cat: string }> = [
  { name: "넷플릭스", price: 17000, cat: "엔터테인먼트" },
  { name: "유튜브 프리미엄", price: 14900, cat: "엔터테인먼트" },
  { name: "스포티파이", price: 11990, cat: "음악" },
  { name: "ChatGPT Plus", price: 29000, cat: "업무 도구" },
  { name: "노션", price: 12000, cat: "업무 도구" },
  { name: "iCloud+", price: 4400, cat: "클라우드" },
  { name: "쿠팡 와우", price: 7890, cat: "쇼핑" },
];

const pad2 = (n: number) => String(n).padStart(2, "0");
const digits = (v: string) => v.replace(/[^\d]/g, "").replace(/^0+(?=\d)/, "");
const withCommas = (v: string) => (v ? Number(v).toLocaleString("ko-KR") : "");

export interface AddSubSheetProps {
  open: boolean;
  onClose: () => void;
  /** 있으면 수정 모드 (상태 변경·삭제 포함) */
  editing?: Subscription;
}

export function AddSubSheet({ open, onClose, editing }: AddSubSheetProps) {
  const { upsert, remove } = useSubscriptions();
  const { busy, error, run } = useSheetAction(onClose);
  const formId = useId();
  const isEdit = editing != null;
  const today = new Date();

  const [name, setName] = useState(editing?.name ?? "");
  const [price, setPrice] = useState(editing ? String(editing.price) : "");
  const [cycle, setCycle] = useState<SubCycle>(editing?.cycle ?? "월");
  const [day, setDay] = useState(editing?.day ?? today.getDate());
  const [month, setMonth] = useState(
    (editing && billingMonth(editing)) ?? today.getMonth() + 1,
  );
  const [cat, setCat] = useState(editing?.cat ?? SUB_CATEGORY_OPTIONS[0].id);
  const [status, setStatus] = useState<SubStatus>(editing?.status ?? "active");

  const [nameError, setNameError] = useState("");
  const [priceError, setPriceError] = useState("");
  const [confirmDel, setConfirmDel] = useState(false);

  // 목록에 없는 예전 분류도 잃지 않게 앞에 붙인다.
  const cats = SUB_CATEGORY_OPTIONS.some((c) => c.id === cat)
    ? SUB_CATEGORY_OPTIONS
    : [{ id: cat, label: cat, color: "var(--sunken)" }, ...SUB_CATEGORY_OPTIONS];

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const n = name.trim();
    const p = Number(price) || 0;
    setNameError(n ? "" : "서비스 이름을 적어 주세요");
    setPriceError(p > 0 ? "" : "금액을 적어 주세요");
    if (!n || p <= 0) return;
    const nameChanged = editing?.name !== n;
    const catChanged = editing?.cat !== cat;
    void run(
      () =>
        upsert({
          ...editing,
          name: n,
          price: p,
          cycle,
          day,
          next: cycle === "년" ? `${pad2(month)}.${pad2(day)}` : undefined,
          cat,
          status,
          // 이름·분류를 바꾸면 머리글자·색은 새 값에서 다시 정해지게 비운다.
          initial: nameChanged ? undefined : editing?.initial,
          color: catChanged ? undefined : editing?.color,
        }),
      isEdit ? "구독을 저장했어요" : "구독을 추가했어요",
      SAVE_FAILED,
    );
  };

  const del = () => {
    if (!editing) return;
    void run(
      () => remove(editing.id),
      "구독을 삭제했어요",
      DELETE_FAILED,
    );
  };

  const footer = confirmDel ? (
    <>
      <p className={f.confirm}>목록에서 지울까요?</p>
      <Button size="lg" onClick={() => setConfirmDel(false)} disabled={busy}>
        아니요
      </Button>
      <Button variant="danger" size="lg" onClick={del} disabled={busy}>
        삭제
      </Button>
    </>
  ) : (
    <>
      {isEdit && (
        <Button variant="danger" size="lg" onClick={() => setConfirmDel(true)}>
          <Icon name="trash" size={16} />
          삭제
        </Button>
      )}
      <Button
        type="submit"
        form={formId}
        variant="primary"
        size="lg"
        className={f.grow}
        disabled={busy}
      >
        {busy ? "저장 중…" : isEdit ? "저장" : "구독 추가"}
      </Button>
    </>
  );

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={isEdit ? "구독 수정" : "새 구독"}
      description={isEdit ? undefined : "정기적으로 빠져나가는 결제를 적어 둬요"}
      error={error}
      footer={footer}
    >
      <form id={formId} className={f.form} onSubmit={submit} noValidate>
        {!isEdit && (
          <div className={f.group} role="group" aria-labelledby={`${formId}-preset`}>
            <span id={`${formId}-preset`} className={f.groupLabel}>
              자주 쓰는 서비스
            </span>
            <div className={f.chipsScroll}>
              {PRESETS.map((p) => (
                <Chip
                  key={p.name}
                  onClick={() => {
                    setName(p.name);
                    setPrice(String(p.price));
                    setCat(p.cat);
                    setNameError("");
                    setPriceError("");
                  }}
                >
                  {p.name}
                </Chip>
              ))}
            </div>
          </div>
        )}

        <Field label="서비스 이름" error={nameError}>
          <input
            value={name}
            enterKeyHint="next"
            placeholder="예: 넷플릭스"
            onChange={(e) => {
              setName(e.target.value);
              if (nameError) setNameError("");
            }}
          />
        </Field>

        <Field label={cycle === "년" ? "1년 결제 금액" : "한 달 결제 금액"} error={priceError} trailing="원">
          <input
            inputMode="numeric"
            autoComplete="off"
            enterKeyHint="done"
            placeholder="0"
            value={withCommas(price)}
            onChange={(e) => {
              setPrice(digits(e.target.value));
              if (priceError) setPriceError("");
            }}
          />
        </Field>

        <div className={f.group}>
          <span id={`${formId}-cycle`} className={f.groupLabel}>
            결제 주기
          </span>
          <Segmented
            size="lg"
            aria-labelledby={`${formId}-cycle`}
            block
            value={cycle}
            onChange={setCycle}
            options={CYCLE_OPTIONS}
          />
        </div>

        {cycle === "년" && (
          <NumberGrid
            label="결제 월"
            count={12}
            unit="월"
            value={month}
            onChange={setMonth}
            cols={6}
            className={f.monthGrid}
          />
        )}
        <NumberGrid
          label={cycle === "년" ? `결제일 · 매년 ${month}월 ${day}일` : `결제일 · 매월 ${day}일`}
          count={31}
          unit="일"
          value={day}
          onChange={setDay}
        />
        {cycle === "월" && day > 28 && (
          <p className={f.hint}>{day}일이 없는 달은 건너뛰고 다음 달에 결제돼요.</p>
        )}

        <div className={f.group} role="group" aria-labelledby={`${formId}-cat`}>
          <span id={`${formId}-cat`} className={f.groupLabel}>
            분류
          </span>
          <div className={f.chips}>
            {cats.map((c) => (
              <Chip key={c.id} selected={cat === c.id} onClick={() => setCat(c.id)}>
                <span className={f.dot} style={{ background: c.color }} aria-hidden="true" />
                {c.label}
              </Chip>
            ))}
          </div>
        </div>

        {isEdit && (
          <div className={f.group}>
            <span id={`${formId}-status`} className={f.groupLabel}>
              상태
            </span>
            <Segmented
              size="lg"
              aria-labelledby={`${formId}-status`}
              block
              value={status}
              onChange={setStatus}
              options={STATUS_OPTIONS}
            />
            {status === "paused" && (
              <p className={f.hint}>월 구독료 합계에서 빠지고 목록에는 남아 있어요.</p>
            )}
          </div>
        )}
      </form>
    </Sheet>
  );
}

/** 1…count 중 하나를 고르는 칸 격자. radiogroup + 화살표 키 로빙 포커스. */
function NumberGrid({
  label,
  count,
  unit,
  value,
  onChange,
  cols = 7,
  className,
}: {
  label: string;
  count: number;
  unit: string;
  value: number;
  onChange: (v: number) => void;
  /** 한 줄 칸 수 — 위/아래 화살표 이동 폭 */
  cols?: number;
  className?: string;
}) {
  const labelId = useId();
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const delta: Record<string, number> = {
      ArrowRight: 1,
      ArrowLeft: -1,
      ArrowDown: cols,
      ArrowUp: -cols,
    };
    let next = value;
    if (e.key in delta) next = value + delta[e.key];
    else if (e.key === "Home") next = 1;
    else if (e.key === "End") next = count;
    else return;
    e.preventDefault();
    next = Math.min(count, Math.max(1, next));
    if (next === value) return;
    onChange(next);
    e.currentTarget.querySelector<HTMLElement>(`[data-n="${next}"]`)?.focus();
  };

  return (
    <div className={f.group}>
      <span id={labelId} className={f.groupLabel}>
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        tabIndex={-1}
        onKeyDown={onKey}
        className={`${f.dayGrid} ${className ?? ""}`}
      >
        {Array.from({ length: count }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n}${unit}`}
            data-n={n}
            tabIndex={value === n ? 0 : -1}
            className={f.dayCell}
            onClick={() => onChange(n)}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}
