import { useRef, useState } from "react";
import { Amount, Badge, Button } from "@/components/ui";
import { catsFor } from "@/lib/txn-parse";
import { editImportLabel, type ImportRow, type reviewStatement } from "@/lib/transaction-import";
import styles from "./TransactionImport.module.css";

const SIZE = 20;
interface Props {
  review: ReturnType<typeof reviewStatement>;
  changeRows: (update: (row: ImportRow) => ImportRow) => void;
  busy: boolean;
}

export function ImportPreview({ review: { rows, errors }, changeRows, busy }: Props) {
  const [page, setPage] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const duplicates = rows.filter((r) => r.duplicate).length;
  const transfers = rows.filter((r) => r.transfer).length;
  const [onlyTransfers, setOnlyTransfers] = useState(false);
  const visible = onlyTransfers ? rows.filter((r) => r.transfer) : rows;
  const pages = Math.ceil(visible.length / SIZE);
  const selected = rows.filter((r) => r.selected).length;
  function goTo(index: number) {
    setPage(index);
    list.current?.focus({ preventScroll: true });
    list.current?.scrollIntoView({ block: "start" });
  }

  return (
    <>
      <div className={styles.flags}>
        <strong>총 {rows.length + errors.length}건</strong>
        {duplicates > 0 && <Badge tone="highlight">중복 의심 {duplicates}건</Badge>}
        {transfers > 0 && <Badge tone="highlight">이체 의심 {transfers}건</Badge>}
        {errors.length > 0 && <Badge tone="alert">오류 {errors.length}건</Badge>}
      </div>
      {errors.length > 0 && (
        <details className={styles.issues}>
          <summary>가져올 수 없는 {errors.length}건 확인</summary>
          {errors.map(({ line, message }) => <p key={line}>{line}행 · {message}</p>)}
        </details>
      )}
      {!rows.length ? <p className={styles.note}>등록할 거래가 없어요. 이전 단계에서 원본을 확인해 주세요.</p> : (
        <>
          <p className={styles.note}>
            중복·이체 의심 거래는 직접 선택해 주세요. 이체는 거래명에 용도(예: 수도비)를 적으면 분류를 추천해요. 선택한 이체는 수입·지출에 포함돼요.
          </p>
          <div className={styles.tools}>
            <strong>전체 {selected}건 선택</strong>
            {transfers > 0 && (
              <Button size="sm" aria-pressed={onlyTransfers} disabled={busy}
                onClick={() => { setOnlyTransfers(!onlyTransfers); setPage(0); }}>
                {onlyTransfers ? "모두 보기" : "이체만 보기"}
              </Button>
            )}
            <Button size="sm" disabled={busy} onClick={() => changeRows((r) => ({
              ...r, selected: !r.duplicate && !r.transfer,
            }))}>기본 선택</Button>
            <Button size="sm" disabled={busy || !selected} onClick={() => changeRows((r) => ({ ...r, selected: false }))}>
              전체 해제
            </Button>
          </div>
          <ul className={styles.list} ref={list} tabIndex={-1} aria-label="가져올 거래">
            {visible.slice(page * SIZE, (page + 1) * SIZE).map((item) => {
              const { line, txn, duplicate, transfer, selected: checked } = item;
              const partyLabel = txn.type === "in" ? "입금자" : "받는 분";
              const update = (changes: Partial<ImportRow>) =>
                changeRows((row) => row.line === line ? { ...row, ...changes } : row);
              return (
                <li key={line} className={styles.row}>
                  <input type="checkbox" aria-label={`${line}행 선택`} checked={checked} disabled={busy}
                    onChange={(e) => update({ selected: e.target.checked })} />
                  <div className={styles.details}>
                    <div className={styles.flags}>
                      <span>{txn.date} {txn.time}</span>
                      {duplicate && <Badge tone="highlight">중복 의심</Badge>}
                      {transfer && <Badge tone="highlight">이체 의심</Badge>}
                      {item.suggested && <Badge tone="highlight">이전 거래 추천</Badge>}
                    </div>
                    {transfer && <small className={styles.source}>
                      {item.sourceLabel && <>은행 표기 · {item.sourceLabel}<br /></>}거래명
                    </small>}
                    <input
                      type="text" aria-label={`${line}행 거래명`} value={txn.label} disabled={busy}
                      aria-invalid={checked && !txn.label.trim()} placeholder="거래명을 입력하세요"
                      onChange={(e) => update(editImportLabel(item, e.target.value))}
                    />
                  </div>
                  <div className={styles.values}>
                    <Amount value={txn.amount} type={txn.type} />
                    <select aria-label={`${line}행 분류`} value={txn.cat} disabled={busy}
                      onChange={(e) => update({ categoryPicked: true, suggested: false, txn: { ...txn, cat: e.target.value } })}>
                      {catsFor(txn.type).map((cat) => <option key={cat}>{cat}</option>)}
                    </select>
                  </div>
                  <details className={styles.party} open={transfer || !!txn.counterparty}>
                    <summary>{partyLabel}{!transfer && !txn.counterparty ? " 추가" : ""}</summary>
                    <input type="text" aria-label={`${line}행 ${partyLabel}`} autoComplete="off"
                      placeholder={`${partyLabel} 이름 (선택)`} value={txn.counterparty ?? ""} disabled={busy}
                      onChange={(e) => update({
                        suggested: false,
                        txn: {
                          ...txn, counterparty: e.target.value,
                          ...(item.suggested ? { label: "이체", cat: "이체" } : {}),
                        },
                      })} />
                  </details>
                </li>
              );
            })}
          </ul>
          {pages > 1 && (
            <div className={styles.pages}>
              <Button size="sm" disabled={busy || page === 0} onClick={() => goTo(page - 1)}>이전 페이지</Button>
              <span>{page + 1} / {pages}</span>
              <Button size="sm" disabled={busy || page + 1 >= pages} onClick={() => goTo(page + 1)}>다음 페이지</Button>
            </div>
          )}
          {rows.some((r) => r.selected && !r.txn.label.trim()) &&
            <p role="alert">선택한 거래의 빈 거래명을 입력해 주세요.</p>}
        </>
      )}
    </>
  );
}
