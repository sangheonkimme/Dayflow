import { useLedgerRules } from "@/data/LedgerProvider";
import { categoryKey, partyName } from "@/lib/ledger-automation";
import { memo, useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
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

type Flag = "duplicate" | "transfer" | "autopay" | "cash";
const FLAGS: Record<Flag, [string, BadgeTone]> = {
  duplicate: ["중복 의심", "alert"],
  transfer: ["이체", "highlight"],
  autopay: ["자동이체", "highlight"],
  cash: ["현금", "neutral"],
};
const FLAG_ORDER: Flag[] = ["duplicate", "transfer", "autopay", "cash"];
// 종류마다 앞의 몇 건만 펼친다. 접는 건수가 적으면 그냥 다 보여 준다.
const FOLD = 5;
const MIN_FOLDED = 3;

function flagOf(row: ImportRow): Flag {
  if (row.duplicate) return "duplicate";
  if (row.transferType === "cash") return "cash";
  return row.transferType ? "autopay" : "transfer";
}
const INCLUDE_OPTIONS = [
  { value: "in", label: "포함" },
  { value: "out", label: "제외" },
] as const;

export const needsReview = (row: ImportRow) => row.duplicate || row.transfer;
export const isInvalidRow = (row: ImportRow) => row.selected && !row.txn.label.trim();

function monthLabel(date: string, year: number) {
  const [y, m] = date.split("-").map(Number);
  return `${y === year ? "" : `${y}년 `}${m}월`;
}

type Day = { date: string; rows: ImportRow[] };
type Month = { key: string; days: Day[]; rows: ImportRow[] };

// 달 → 날 순으로 묶는다. 원문이 날짜순이 아니어도 같은 달·같은 날은 한 묶음이 되고, 처음 나온 순서를 따른다.
function byMonth(rows: readonly ImportRow[]) {
  const months = new Map<string, Month>();
  const days = new Map<string, Day>();
  for (const row of rows) {
    const { date } = row.txn;
    const key = date.slice(0, 7);
    let month = months.get(key);
    if (!month) months.set(key, month = { key, days: [], rows: [] });
    month.rows.push(row);
    let day = days.get(date);
    if (!day) {
      day = { date, rows: [] };
      days.set(date, day);
      month.days.push(day);
    }
    day.rows.push(row);
  }
  return [...months.values()];
}

function dayLabel(date: string, year: number) {
  const [y, m, d] = date.split("-").map(Number);
  const md = `${date.slice(5, 7)}.${date.slice(8, 10)}`;
  return `${y === year ? "" : `${y}.`}${md} ${DOW[new Date(y, m - 1, d).getDay()]}`;
}

function RememberCategory({ row, busy }: { row: ImportRow; busy: boolean }) {
  const { categories } = useLedgerRules();
  const { txn } = row;
  const party = partyName(txn.counterparty || row.originalMerchant);
  const category = txn.cat;
  if (!party || !category || !row.selected || (!row.categoryPicked && !row.ruleApplied)) return null;
  const saved = categories.active.get(categoryKey(txn.type, party));
  if (row.ruleApplied && saved !== category) return null;
  return (
    <div className={styles.remember}>
      {saved === txn.cat ? <span>자동 분류 · {party} → {saved}</span> :
        <Button size="sm" disabled={busy} onClick={() => void categories.change({
          kind: txn.type, party, category,
        })}>{party} · 다음부터 {txn.cat}로 분류</Button>}
    </div>
  );
}

function CategorySelect({ row, update, busy, id }: { row: ImportRow; update: Update; busy: boolean; id?: string }) {
  const { line, txn } = row;
  return (
    <select id={id} aria-label={`${line}행 분류`} value={txn.cat} disabled={busy}
      onChange={(e) => update(line, (r) => ({
        ...r, categoryPicked: true, ruleApplied: false, suggested: false, txn: { ...r.txn, cat: e.target.value },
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
  if (row.suggested && row.ruleApplied) return "지난 용도에 저장한 자동 분류를 적용했어요.";
  if (row.suggested) return `지난번과 같은 상대·금액이라 지난 용도(${txn.label} · ${txn.cat})를 채웠어요.`;
  if (row.previous) return `지난번 용도(${row.previous.label} · ${row.previous.cat})와 금액이 달라 채우지 않았어요.`;
  if (row.transferType === "bill") return "요금 자동이체로 보고 포함했어요. 분류를 확인해 주세요.";
  if (row.transferType === "autopay") return "카드대금·저축처럼 내 돈을 옮기는 거래라 제외했어요.";
  if (row.transferType === "cash") return "현금 사용을 따로 적는다면 제외해 주세요.";
}

const ReviewRow = memo(function ReviewRow({ row, busy, update, year }: { row: ImportRow; busy: boolean; update: Update; year: number }) {
  const uid = useId();
  const { line, txn, duplicateOf, selected } = row;
  const party = txn.counterparty?.trim();
  const partyLabel = txn.type === "in" ? "입금자" : "받는 분";
  const [badge, tone] = FLAGS[flagOf(row)];
  // 사람에게 보낸 이체는 중복이어도 상대방으로 보여 준다. 자동이체·현금은 원래 이름을 쓴다.
  const personal = !!party && !row.transferType;
  const labelName = personal ? "용도" : "거래명";
  const title = personal
    ? (txn.type === "in" ? `${party}님이 보냄` : `${party}에게 보냄`)
    : txn.label.trim() || "거래명 없음";
  const note = reviewNote(row);
  const showFields = selected && (row.transfer || isInvalidRow(row));

  return (
    <li className={styles.review} data-selected={selected} data-line={line}>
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
          <Icon name={row.suggested || row.transferType === "bill" ? "check" : "alert"} size={16} />
          <p>{note}</p>
          {row.previous && (
            <Button size="sm" disabled={busy} onClick={() => update(line, applyPrevious)}>이 용도로 포함</Button>
          )}
        </div>
      )}
      {showFields && (
        <div className={styles.fields}>
          <div className={styles.field} data-area="label">
            <label htmlFor={`${uid}-label`}>{labelName}</label>
            <LabelInput row={row} update={update} busy={busy} name={labelName} id={`${uid}-label`} />
          </div>
          {row.transfer && !row.transferType && (
            <div className={styles.field} data-area="party">
              <label htmlFor={`${uid}-party`}>{partyLabel}</label>
              <input id={`${uid}-party`} type="text" aria-label={`${line}행 ${partyLabel}`} autoComplete="off" value={txn.counterparty ?? ""}
                disabled={busy} placeholder={partyLabel}
                // 이전 용도는 상대방 이름으로 찾은 것이라 상대가 바뀌면 함께 지운다.
                onChange={(e) => update(line, (r) => ({
                  ...r, suggested: false, previous: undefined, ruleApplied: false,
                  txn: { ...r.txn, counterparty: e.target.value, ...(r.suggested ? { label: "이체" } : {}), ...((r.ruleApplied || r.suggested) ? { cat: "이체" } : {}) },
                }))} />
            </div>
          )}
          <div className={styles.field} data-area="cat">
            <label htmlFor={`${uid}-cat`}>분류</label>
            <CategorySelect row={row} update={update} busy={busy} id={`${uid}-cat`} />
          </div>
        </div>
      )}
      <RememberCategory row={row} busy={busy} />
    </li>
  );
});

const RegularRow = memo(function RegularRow({ row, busy, update }: { row: ImportRow; busy: boolean; update: Update }) {
  const { line, txn, selected } = row;
  const invalid = isInvalidRow(row);
  const label = txn.label.trim();
  // null 이면 보기 상태다. 고치는 동안은 입력값만 들고 있다가 포커스를 벗어나거나 Enter 를 누르면 미리보기에 반영한다.
  const [draft, setDraft] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const nameButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const drafting = draft !== null;
  // 거래명이 빈 행은 늘 입력 칸으로 둔다. 저장 버튼 옆 안내에서 바로 찾아갈 수 있다.
  const editing = drafting || invalid;

  useLayoutEffect(() => {
    if (drafting && input.current && input.current !== document.activeElement) {
      input.current.focus();
      input.current.select();
    }
  }, [drafting]);
  useLayoutEffect(() => {
    if (!editing && returnFocus.current) nameButton.current?.focus();
    returnFocus.current = false;
  }, [editing]);

  const commit = () => {
    if (draft === null) return;
    if (draft !== txn.label) update(line, (r) => editImportLabel(r, draft));
    setDraft(null);
  };

  return (
    <li className={styles.item} data-selected={selected}>
      <div className={styles.itemLine}>
        <input type="checkbox" aria-label={`${line}행 선택`} checked={selected} disabled={busy}
          onChange={(e) => update(line, (r) => ({ ...r, selected: e.target.checked }))} />
        <div className={styles.itemBody}>
          {editing ? (
            <input ref={input} className={styles.nameInput} type="text" aria-label={`${line}행 거래명`} autoComplete="off"
              enterKeyHint="done" placeholder="거래명을 입력해 주세요" aria-invalid={invalid} disabled={busy}
              value={draft ?? txn.label}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  returnFocus.current = !!draft?.trim();
                  commit();
                } else if (e.key === "Escape" && drafting) {
                  // 창을 닫지 않고 고치던 값만 버린다.
                  e.preventDefault();
                  returnFocus.current = true;
                  setDraft(null);
                }
              }} />
          ) : (
            <button ref={nameButton} type="button" className={styles.nameButton} data-empty={!label} disabled={busy}
              aria-label={`${label || "거래명 없음"}, 거래명 고치기`} onClick={() => setDraft(txn.label)}>
              {label || "거래명 없음"}
            </button>
          )}
          <span className={styles.itemMeta}>
            <span>{txn.time}</span>
            <span className={styles.cat} data-other={txn.cat === "기타"}>
              {txn.cat}
              <Icon name="chevronDown" size={12} />
              <CategorySelect row={row} update={update} busy={busy} />
            </span>
          </span>
          <Amount value={txn.amount} type={txn.type} className={styles.amount} />
        </div>
      </div>
      <RememberCategory row={row} busy={busy} />
    </li>
  );
});

export function ImportPreview({ review: { rows, errors }, changeRows, busy }: Props) {
  const reviewId = useId();
  const restId = useId();
  // '기타만 보기'는 켤 때의 목록을 고정한다. 분류를 고른 행이 바로 사라지지 않는다.
  const [otherLines, setOtherLines] = useState<ReadonlySet<number> | null>(null);
  const [unfolded, setUnfolded] = useState<ReadonlySet<Flag>>(new Set());
  // 여러 달이면 첫 달만 펼친다. 접힌 달도 머리의 체크박스로 한 번에 넣고 뺄 수 있다.
  const [closed, setClosed] = useState<ReadonlySet<string>>(() =>
    new Set(byMonth(rows.filter((row) => !needsReview(row))).slice(1).map((month) => month.key)));
  const reviewList = useRef<HTMLDivElement>(null);
  const year = useMemo(() => new Date().getFullYear(), []);
  const update = useCallback<Update>((line, change) =>
    changeRows((row) => row.line === line ? change(row) : row), [changeRows]);
  const selectAll = (targets: readonly ImportRow[], selected: boolean) => {
    const lines = new Set(targets.map((row) => row.line));
    changeRows((row) => lines.has(row.line) && row.selected !== selected ? { ...row, selected } : row);
  };
  const toggleMonth = (key: string) => setClosed((current) => {
    const next = new Set(current);
    if (!next.delete(key)) next.add(key);
    return next;
  });

  const pending = rows.filter(needsReview);
  const groups = FLAG_ORDER.map((flag) => {
    const all = pending.filter((row) => flagOf(row) === flag);
    // 순서로만 접어서 포함 여부를 바꿔도 행이 사라지지 않는다. 거래명이 빈 행은 늘 보여 준다.
    const folded = !unfolded.has(flag) && all.length - FOLD >= MIN_FOLDED;
    const shown = folded ? all.filter((row, i) => i < FOLD || isInvalidRow(row)) : all;
    const included = all.filter((row) => row.selected && !shown.includes(row)).length;
    return { flag, all, shown, included };
  }).filter((group) => group.all.length > 0);
  // 같은 내역을 다시 붙여넣으면 새 거래는 이체 정도만 남는다. 그때 이유를 먼저 알려 준다.
  const saved = rows.filter((row) => row.duplicateOf && !row.duplicateOf.line).length;
  const unfold = (flag: Flag, shown: readonly ImportRow[], all: readonly ImportRow[]) => {
    const first = all.find((row) => !shown.includes(row));
    flushSync(() => setUnfolded((current) => new Set(current).add(flag)));
    // 버튼이 사라지므로 처음 펼친 거래의 포함 여부로 포커스를 옮긴다.
    reviewList.current?.querySelector<HTMLElement>(`[data-line="${first?.line}"] button`)?.focus();
  };
  const regular = rows.filter((row) => !needsReview(row));
  const others = regular.filter((row) => row.txn.cat === "기타");
  const filtered = otherLines !== null;
  // 거래명이 빈 행은 '기타만 보기'에서도 숨기지 않는다.
  const visible = otherLines
    ? regular.filter((row) => otherLines.has(row.line) || isInvalidRow(row))
    : regular;
  const months = byMonth(visible);
  const foldMonths = months.length > 1;

  return (
    <>
      {errors.length > 0 && (
        <details className={styles.issues}>
          <summary>읽지 못한 {errors.length}행이 있어요</summary>
          {errors.map(({ line, message }) => <p key={line}>{line}행 · {message}</p>)}
        </details>
      )}
      {!rows.length && <p className={styles.empty}>등록할 거래가 없어요. 이전 단계에서 원본을 확인해 주세요.</p>}
      {saved > 0 && regular.length === 0 && (
        <div className={styles.notice} role="status">
          <Icon name="check" size={16} />
          <p>
            <strong>{saved === rows.length ? `${saved}건 모두` : `${saved}건은`} 이미 저장된 거래와 겹쳐요.</strong>{" "}
            같은 내역을 다시 붙여넣었다면 창을 닫아도 돼요.
          </p>
        </div>
      )}

      {pending.length > 0 && (
        <section className={styles.section} aria-labelledby={reviewId}>
          <div className={styles.sectionHead}>
            <div>
              <h4 id={reviewId}>확인이 필요해요 <Badge tone="highlight">{pending.length}</Badge></h4>
              <p>중복·이체·자동이체로 보이는 거래예요. 가져올 것만 포함해 주세요.</p>
            </div>
            <span className={styles.count} aria-live="polite">{pending.filter((r) => r.selected).length}건 포함</span>
          </div>
          <div className={styles.list} ref={reviewList}>
            {groups.map(({ flag, all, shown, included }) => (
              <div key={flag} className={styles.day}>
                <div className={styles.groupHead}>
                  <span>{FLAGS[flag][0]} {all.length}건</span>
                  {all.length > 1 && (() => {
                    const every = all.every((row) => row.selected);
                    const action = every ? "모두 제외" : "모두 포함";
                    return (
                      <Button variant="ghost" size="sm" disabled={busy} aria-label={`${FLAGS[flag][0]} ${all.length}건 ${action}`}
                        onClick={() => selectAll(all, !every)}>
                        {action}
                      </Button>
                    );
                  })()}
                </div>
                <ul aria-label={`${FLAGS[flag][0]} ${all.length}건`}>
                  {shown.map((row) => <ReviewRow key={row.line} row={row} busy={busy} update={update} year={year} />)}
                </ul>
                {shown.length < all.length && (
                  <Button variant="ghost" size="sm" block className={styles.more} disabled={busy}
                    onClick={() => unfold(flag, shown, all)}>
                    나머지 {all.length - shown.length}건 더 보기{included > 0 && ` · ${included}건 포함`}
                  </Button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {regular.length > 0 && (
        <section className={styles.section} aria-labelledby={restId}>
          <div className={styles.sectionHead}>
            <div>
              <h4 id={restId}>그대로 가져와요 <Badge>{regular.filter((r) => r.selected).length}</Badge></h4>
              <p>거래명이나 분류를 누르면 바로 고칠 수 있어요.</p>
            </div>
            {(others.length > 0 || filtered) && (
              <Chip size="sm" selected={filtered} disabled={busy}
                onClick={() => setOtherLines(filtered ? null : new Set(others.map((row) => row.line)))}>
                ‘기타’ {others.length}건만 보기
              </Chip>
            )}
          </div>
          <div className={styles.list}>
            {months.map(({ key, days, rows: monthRows }) => {
              const label = monthLabel(`${key}-01`, year);
              const selected = monthRows.filter((row) => row.selected);
              const every = selected.length === monthRows.length;
              let income = 0;
              let expense = 0;
              for (const { txn } of selected) {
                if (txn.type === "in") income += txn.amount;
                else expense += Math.abs(txn.amount);
              }
              // 기타만 보기 중이거나 거래명이 빈 행이 있으면 접지 않는다.
              const expanded = !foldMonths || filtered || !closed.has(key) || monthRows.some(isInvalidRow);
              const summary = (
                <>
                  <span className={styles.monthName}>{label}</span>
                  <span className={styles.monthCount}>
                    {every ? `${monthRows.length}건` : `${monthRows.length}건 중 ${selected.length}건`}
                  </span>
                  <span className={styles.monthTotals}>
                    {income > 0 && <Amount value={income} type="in" className={styles.monthAmount} />}
                    {expense > 0 && <Amount value={-expense} type="out" className={styles.monthAmount} />}
                  </span>
                </>
              );
              return (
                <div key={key} className={styles.month}>
                  <div className={styles.monthHead}>
                    <input type="checkbox" aria-label={`${label} 전체 선택`} checked={every} disabled={busy}
                      ref={(el) => { if (el) el.indeterminate = selected.length > 0 && !every; }}
                      onChange={() => selectAll(monthRows, !every)} />
                    {foldMonths ? (
                      <button type="button" className={styles.monthButton} aria-expanded={expanded}
                        aria-controls={expanded ? `${restId}-${key}` : undefined} disabled={busy} onClick={() => toggleMonth(key)}>
                        {summary}
                        <Icon name={expanded ? "chevronUp" : "chevronDown"} size={16} />
                      </button>
                    ) : (
                      <div className={styles.monthButton}>{summary}</div>
                    )}
                  </div>
                  {expanded && (
                    <div id={`${restId}-${key}`} className={styles.monthBody}>
                      {days.map(({ date, rows: dayRows }) => (
                        <div key={date} className={styles.day}>
                          <p className={styles.dayLabel}>{dayLabel(date, year)}</p>
                          <ul aria-label={dayLabel(date, year)}>
                            {dayRows.map((row) => (
                              <RegularRow key={row.line} row={row} busy={busy} update={update} />
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
