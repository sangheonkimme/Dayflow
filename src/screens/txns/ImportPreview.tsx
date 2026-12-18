import { memo, useCallback, useId, useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { Amount, Badge, Button, Chip, Segmented, type BadgeTone } from "@/components/ui";
import { DOW } from "@/lib/date";
import { formatAmount } from "@/lib/format";
import { catsFor } from "@/lib/txn-parse";
import { applyPrevious, editImportLabel, type ImportRow, type reviewStatement } from "@/lib/transaction-import";
import styles from "./TransactionImport.module.css";

type Update = (line: number, change: (row: ImportRow) => ImportRow) => void;

interface Props {
  review: ReturnType<typeof reviewStatement>;
  changeRows: (update: (row: ImportRow) => ImportRow) => void;
  busy: boolean;
}

const FLAGS: Record<"duplicate" | "transfer" | "autopay" | "cash", [string, BadgeTone]> = {
  duplicate: ["중복 의심", "alert"],
  transfer: ["이체", "highlight"],
  autopay: ["자동이체", "highlight"],
  cash: ["현금", "neutral"],
};
const INCLUDE_OPTIONS = [
  { value: "in", label: "포함" },
  { value: "out", label: "제외" },
] as const;

export const needsReview = (row: ImportRow) => row.duplicate || row.transfer;
export const isInvalidRow = (row: ImportRow) => row.selected && !row.txn.label.trim();

function dayLabel(date: string, year: number) {
  const [y, m, d] = date.split("-").map(Number);
  const md = `${date.slice(5, 7)}.${date.slice(8, 10)}`;
  return `${y === year ? "" : `${y}.`}${md} ${DOW[new Date(y, m - 1, d).getDay()]}`;
}

function CategorySelect({ row, update, busy, id }: { row: ImportRow; update: Update; busy: boolean; id: string }) {
  const { line, txn } = row;
  return (
    <select id={id} aria-label={`${line}행 분류`} value={txn.cat} disabled={busy}
      onChange={(e) => update(line, (r) => ({
        ...r, categoryPicked: true, suggested: false, txn: { ...r.txn, cat: e.target.value },
      }))}>
      {catsFor(txn.type).map((cat) => <option key={cat}>{cat}</option>)}
    </select>
  );
}

function LabelInput({ row, update, busy, name, id }: { row: ImportRow; update: Update; busy: boolean; name: string; id: string }) {
  const { line, txn } = row;
  return (
    <input id={id} type="text" aria-label={`${line}행 ${name}`} autoComplete="off" value={txn.label} disabled={busy}
      placeholder={row.previous ? `${name} (지난번: ${row.previous.label})` : name}
      aria-invalid={isInvalidRow(row)}
      onChange={(e) => update(line, (r) => editImportLabel(r, e.target.value))} />
  );
}

function reviewNote(row: ImportRow): string | undefined {
  const { txn } = row;
  if (row.suggested) return `지난번과 같은 상대·금액이라 지난 용도(${txn.label} · ${txn.cat})를 채웠어요.`;
  if (row.previous) return `지난번 용도(${row.previous.label} · ${row.previous.cat})와 금액이 달라 채우지 않았어요.`;
  if (row.transferType === "autopay") return "요금 납부라면 포함하고 분류를 골라 주세요.";
  if (row.transferType === "cash") return "현금 사용을 따로 적는다면 제외해 주세요.";
}

const ReviewRow = memo(function ReviewRow({ row, busy, update, year }: { row: ImportRow; busy: boolean; update: Update; year: number }) {
  const uid = useId();
  const { line, txn, duplicate, duplicateOf, selected } = row;
  const party = txn.counterparty?.trim();
  const partyLabel = txn.type === "in" ? "입금자" : "받는 분";
  const [badge, tone] = FLAGS[duplicate ? "duplicate" : row.transferType ?? "transfer"];
  const title = !duplicate && party && row.transferType !== "cash"
    ? (txn.type === "in" ? `${party}님이 보냄` : `${party}에게 보냄`)
    : txn.label.trim() || "거래명 없음";
  const note = reviewNote(row);
  const showFields = selected && (row.transfer || isInvalidRow(row));

  return (
    <li className={styles.review} data-selected={selected}>
      <div className={styles.reviewHead}>
        <div className={styles.meta}>
          <Badge tone={tone}>{badge}</Badge>
          <span className={styles.when}>{dayLabel(txn.date, year)} {txn.time}</span>
          {row.source && <span className={styles.source} title={row.source}>원문 {row.source}</span>}
        </div>
        <strong className={styles.title}>{title}</strong>
        <Amount value={txn.amount} type={txn.type} className={`${styles.amount} ${styles.reviewAmount}`} />
        <Segmented size="md" className={styles.include} aria-label={`${line}행 포함 여부`} options={INCLUDE_OPTIONS}
          disabled={busy} value={selected ? "in" : "out"}
          onChange={(value) => update(line, (r) => ({ ...r, selected: value === "in" }))} />
      </div>
      {duplicateOf && (
        <p className={styles.compare}>
          <span className={styles.compareLabel}>{duplicateOf.line ? `${duplicateOf.line}행` : "이미 저장된 거래"}</span>
          <span className={styles.compareText}>
            {dayLabel(duplicateOf.date, year)} {duplicateOf.time} · {duplicateOf.label}
          </span>
          <span className={styles.compareAmount}>{formatAmount(duplicateOf.amount, { type: duplicateOf.amount > 0 ? "in" : "out" })}</span>
        </p>
      )}
      {note && (
        <div className={styles.note}>
          <Icon name={row.suggested ? "check" : "alert"} size={16} />
          <p>{note}</p>
          {row.previous && (
            <Button size="sm" disabled={busy} onClick={() => update(line, applyPrevious)}>이 용도로 포함</Button>
          )}
        </div>
      )}
      {showFields && (
        <div className={styles.fields}>
          <div className={styles.field} data-area="label">
            <label htmlFor={`${uid}-label`}>{row.transfer ? "용도" : "거래명"}</label>
            <LabelInput row={row} update={update} busy={busy} name={row.transfer ? "용도" : "거래명"} id={`${uid}-label`} />
          </div>
          {row.transfer && row.transferType !== "cash" && (
            <div className={styles.field} data-area="party">
              <label htmlFor={`${uid}-party`}>{partyLabel}</label>
              <input id={`${uid}-party`} type="text" aria-label={`${line}행 ${partyLabel}`} autoComplete="off" value={txn.counterparty ?? ""}
                disabled={busy} placeholder={partyLabel}
                // 이전 용도는 상대방 이름으로 찾은 것이라 상대가 바뀌면 함께 지운다.
                onChange={(e) => update(line, (r) => ({
                  ...r, suggested: false, previous: undefined,
                  txn: { ...r.txn, counterparty: e.target.value, ...(r.suggested ? { label: "이체", cat: "이체" } : {}) },
                }))} />
            </div>
          )}
          <div className={styles.field} data-area="cat">
            <label htmlFor={`${uid}-cat`}>분류</label>
            <CategorySelect row={row} update={update} busy={busy} id={`${uid}-cat`} />
          </div>
        </div>
      )}
    </li>
  );
});

const RegularRow = memo(function RegularRow({ row, open, busy, update, onToggle }: {
  row: ImportRow; open: boolean; busy: boolean; update: Update; onToggle: (line: number) => void;
}) {
  const uid = useId();
  const { line, txn, selected } = row;
  const invalid = isInvalidRow(row);
  // 거래명을 비운 채로는 접을 수 없다. 저장 버튼 옆 안내에서 바로 찾아갈 수 있게 한다.
  const expanded = open || invalid;
  const label = txn.label.trim();

  return (
    <li className={styles.item} data-selected={selected}>
      <div className={styles.itemLine}>
        <input type="checkbox" aria-label={`${line}행 선택`} checked={selected} disabled={busy}
          onChange={(e) => update(line, (r) => ({ ...r, selected: e.target.checked }))} />
        <button type="button" className={styles.itemButton} aria-expanded={expanded} aria-controls={expanded ? `${uid}-edit` : undefined}
          disabled={busy} onClick={() => onToggle(line)}>
          <span className={styles.itemName} data-empty={!label}>{label || "거래명 없음"}</span>
          <span className={styles.itemMeta}>
            <span>{txn.time}</span>
            <span className={styles.cat} data-other={txn.cat === "기타"}>{txn.cat}</span>
          </span>
          <Amount value={txn.amount} type={txn.type} className={styles.amount} />
        </button>
      </div>
      {expanded && (
        <div className={styles.edit} id={`${uid}-edit`}>
          <div className={styles.field} data-area="label">
            <label htmlFor={`${uid}-label`}>거래명</label>
            <LabelInput row={row} update={update} busy={busy} name="거래명" id={`${uid}-label`} />
          </div>
          <div className={styles.field} data-area="cat">
            <label htmlFor={`${uid}-cat`}>분류</label>
            <CategorySelect row={row} update={update} busy={busy} id={`${uid}-cat`} />
          </div>
          {!invalid && <Button size="sm" disabled={busy} onClick={() => onToggle(line)}>완료</Button>}
        </div>
      )}
    </li>
  );
});

export function ImportPreview({ review: { rows, errors }, changeRows, busy }: Props) {
  const reviewId = useId();
  const restId = useId();
  const [open, setOpen] = useState<number | null>(null);
  const [otherOnly, setOtherOnly] = useState(false);
  const year = useMemo(() => new Date().getFullYear(), []);
  const update = useCallback<Update>((line, change) =>
    changeRows((row) => row.line === line ? change(row) : row), [changeRows]);
  const toggle = useCallback((line: number) => setOpen((current) => current === line ? null : line), []);

  const pending = rows.filter(needsReview);
  const regular = rows.filter((row) => !needsReview(row));
  const others = regular.filter((row) => row.txn.cat === "기타").length;
  const filtered = otherOnly && others > 0;
  // 분류를 바꾸는 중이거나 거래명이 빈 행은 '기타만 보기'에서도 숨기지 않는다.
  const visible = filtered
    ? regular.filter((row) => row.txn.cat === "기타" || row.line === open || isInvalidRow(row))
    : regular;
  const days: { date: string; rows: ImportRow[] }[] = [];
  for (const row of visible) {
    const last = days[days.length - 1];
    if (last?.date === row.txn.date) last.rows.push(row);
    else days.push({ date: row.txn.date, rows: [row] });
  }

  return (
    <>
      {errors.length > 0 && (
        <details className={styles.issues}>
          <summary>읽지 못한 {errors.length}행이 있어요</summary>
          {errors.map(({ line, message }) => <p key={line}>{line}행 · {message}</p>)}
        </details>
      )}
      {!rows.length && <p className={styles.empty}>등록할 거래가 없어요. 이전 단계에서 원본을 확인해 주세요.</p>}

      {pending.length > 0 && (
        <section className={styles.section} aria-labelledby={reviewId}>
          <div className={styles.sectionHead}>
            <div>
              <h4 id={reviewId}>확인이 필요해요 <Badge tone="highlight">{pending.length}</Badge></h4>
              <p>중복이나 이체로 보이는 거래예요. 가져올 것만 포함해 주세요.</p>
            </div>
            <span className={styles.count} aria-live="polite">{pending.filter((r) => r.selected).length}건 포함</span>
          </div>
          <ul className={styles.list} aria-labelledby={reviewId}>
            {pending.map((row) => <ReviewRow key={row.line} row={row} busy={busy} update={update} year={year} />)}
          </ul>
        </section>
      )}

      {regular.length > 0 && (
        <section className={styles.section} aria-labelledby={restId}>
          <div className={styles.sectionHead}>
            <div>
              <h4 id={restId}>그대로 가져와요 <Badge>{regular.filter((r) => r.selected).length}</Badge></h4>
              <p>거래를 누르면 거래명과 분류를 고칠 수 있어요.</p>
            </div>
            {others > 0 && (
              <Chip size="sm" selected={filtered} disabled={busy} onClick={() => setOtherOnly(!filtered)}>
                ‘기타’ {others}건만 보기
              </Chip>
            )}
          </div>
          <div className={styles.list}>
            {days.map(({ date, rows: dayRows }) => (
              <div key={date} className={styles.day}>
                <p className={styles.dayLabel}>{dayLabel(date, year)}</p>
                <ul aria-label={dayLabel(date, year)}>
                  {dayRows.map((row) => (
                    <RegularRow key={row.line} row={row} open={open === row.line} busy={busy} update={update} onToggle={toggle} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
