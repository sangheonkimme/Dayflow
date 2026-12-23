"use client";

import { MonthlyReport } from "./MonthlyReport";
import { LedgerTools } from "@/screens/txns/LedgerTools";
import { memo, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import {
  Amount,
  Button,
  Card,
  EmptyState,
  Field,
  IconButton,
  PageHeader,
  Segmented,
} from "@/components/ui";
import { DOW, toLocalYmd } from "@/lib/date";
import { useTransactions } from "@/data/transactions";
import type { Txn, TxnDraft } from "@/types";
import { buildTransactionsCsv, triggerDownload } from "@/lib/exportData";
import { MonthNavigation } from "@/screens/calendar/MonthNavigation";
import { createTransactionIndex, monthKeyOf, monthLabel, shiftMonth } from "./summary";
import { TransactionImport } from "./LazyTransactionImport";
import { TxnDetail } from "./TxnDetail";
import { TxnsAnalysis } from "./TxnsAnalysis";
import styles from "./TxnsPage.module.css";

// ============================================================
// 거래 — 가계부 + 거래내역 통합 (docs/redesign-2026-12.md §5.3)
// 상단: 제목 + 월 이동 + 액션 → 합계 띠 → 탭(내역 | 분석)
// ============================================================

const PAGE_SIZE = 25;

type Tab = "list" | "analysis";
type TypeFilter = "all" | "out" | "in";

interface TxnsPageProps {
  onAdd?: (prefill?: TxnDraft) => void;
  onEditTxn?: (txn: Txn) => void;
}

function dayLabel(date: string, today: string, yesterday: string): string {
  const md = date.slice(5).replace("-", ".");
  if (date === today) return `오늘 ${md}`;
  if (date === yesterday) return `어제 ${md}`;
  const [y, m, d] = date.split("-").map(Number);
  return `${md} ${DOW[new Date(y, m - 1, d).getDay()]}`;
}

const TxnRow = memo(function TxnRow({
  txn,
  dateLabel,
  firstOfDay,
  selected,
  onSelect,
}: {
  txn: Txn;
  dateLabel: string;
  firstOfDay: boolean;
  selected: boolean;
  onSelect: (id: Txn["id"]) => void;
}) {
  return (
    <tr className={[
      styles.row,
      firstOfDay ? styles.dayStart : "",
      selected ? styles.selected : "",
    ].join(" ")}>
      <td className={styles.cellDate}>
        {firstOfDay ? dateLabel : <span className={styles.srOnly}>{dateLabel}</span>}
      </td>
      <th scope="row" className={styles.cellLabel}>
        <button
          type="button"
          className={styles.rowBtn}
          aria-pressed={selected}
          onClick={() => onSelect(txn.id)}
        >
          <span className={styles.label}>{txn.label}</span>
          {txn.counterparty && (
            <span className={styles.note}>
              {txn.type === "in" ? "입금자" : "받는 분"} {txn.counterparty}
            </span>
          )}
          {txn.note && <span className={styles.note}>{txn.note}</span>}
        </button>
      </th>
      <td>{txn.cat}</td>
      <td className={styles.cellPay}>{txn.pay}</td>
      <td className={styles.cellAmt}>
        <Amount value={txn.amount} type={txn.type === "in" ? "in" : "out"} />
      </td>
    </tr>
  );
});

function TxnsPage({ onAdd, onEditTxn }: TxnsPageProps) {
  const { all, upsert, remove } = useTransactions();
  const [month, setMonth] = useState(() => monthKeyOf(new Date()));
  const [tab, setTab] = useState<Tab>("list");
  const [type, setType] = useState<TypeFilter>("all");
  const [cat, setCat] = useState("all");
  const [pay, setPay] = useState("all");
  const searchInput = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [importOpen, setImportOpen] = useState(false);
  const [exportError, setExportError] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [savingMemo, setSavingMemo] = useState(false);
  // 거래를 바꿔도 실패한 입력을 다시 열 수 있도록 목록 화면에서 보존한다.
  const [failedMemos, setFailedMemos] = useState<Record<string, string>>({});
  const clearFailedMemo = (id: Txn["id"]) => {
    setFailedMemos((current) => {
      if (!(id in current)) return current;
      const next = { ...current };
      delete next[id];
      return next;
    });
  };
  const [activeId, setActiveId] = useState<Txn["id"] | null>(null);

  const index = useMemo(() => createTransactionIndex(all), [all]);
  const monthTxns = index.monthRows(month);
  const totals = index.totals(month);
  const query = q.trim().toLowerCase();
  const filtered = useMemo(
    () => index.filter(month, { type, cat, pay, query }),
    [index, month, type, cat, pay, query],
  );

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const curPage = Math.min(page, pageCount - 1);
  const pageStart = curPage * PAGE_SIZE;
  const pageItems = useMemo(
    () => filtered.slice(pageStart, pageStart + PAGE_SIZE),
    [filtered, pageStart],
  );

  const active =
    (activeId != null && pageItems.find((t) => t.id === activeId)) ||
    pageItems[0] ||
    null;

  // 필터·달이 바뀌면 첫 페이지로.
  const resetPage = () => setPage(0);
  const resetFilters = () => {
    setType("all");
    setCat("all");
    setPay("all");
    setQ("");
    resetPage();
  };
  const showImportedMonth = (importedMonth: string) => {
    setMonth(importedMonth);
    setTab("list");
    setActiveId(null);
    resetFilters();
  };
  const changeMonth = (delta: number) => {
    setMonth((m) => shiftMonth(m, delta));
    setActiveId(null);
    resetPage();
  };

  const downloadCsv = () => {
    setExportError(false);
    try {
      triggerDownload(`dayflow-거래-${month}.csv`, buildTransactionsCsv(filtered, "monthly"), "text/csv");
    } catch {
      setExportError(true);
    }
  };

  const now = new Date();
  const today = toLocalYmd(now);
  const yesterday = toLocalYmd(
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1),
  );

  const pageRows = useMemo(() => {
    let dateLabel = "";
    return pageItems.map((txn, i) => {
      const firstOfDay = i === 0 || pageItems[i - 1].date !== txn.date;
      if (firstOfDay) dateLabel = dayLabel(txn.date, today, yesterday);
      return { txn, dateLabel, firstOfDay };
    });
  }, [pageItems, today, yesterday]);

  return (
    <div data-screen-label="07 거래" className={styles.page}>
      {exportError && <p role="alert">CSV 파일을 내려받지 못했어요. 다시 시도해 주세요.</p>}
      {detailError && <p role="alert">{detailError}</p>}
      <PageHeader
        title="거래"
        actions={
          <>
            <Button
              onClick={downloadCsv}
              disabled={filtered.length === 0}
            >
              <Icon name="download" size={16} />
              CSV 내보내기
            </Button>
            <Button onClick={() => setImportOpen(true)} aria-haspopup="dialog">
              <Icon name="upload" size={16} />
              거래 가져오기
            </Button>
            <Button variant="primary" onClick={() => onAdd?.()}>
              <Icon name="plus" size={16} />
              기록 추가
            </Button>
          </>
        }
      >
        <MonthNavigation
          label={monthLabel(month)}
          onPrevious={() => changeMonth(-1)}
          onNext={() => changeMonth(1)}
        />
      </PageHeader>

      <Card
        as="section"
        padding="none"
        className={styles.summary}
        aria-label={`${monthLabel(month)} 합계`}
      >
        <div className={styles.sumCell}>
          <span className={styles.sumLabel}>수입</span>
          <Amount value={totals.income} type="in" size="xl" />
        </div>
        <div className={styles.sumCell}>
          <span className={styles.sumLabel}>지출</span>
          <Amount value={totals.expense} type="out" size="xl" />
        </div>
        <div className={styles.sumCell}>
          <span className={styles.sumLabel}>남은 돈</span>
          <Amount value={totals.income - totals.expense} size="xl" />
        </div>
        <div className={styles.sumCell}>
          <span className={styles.sumLabel}>건수</span>
          <span className={styles.sumCount}>{monthTxns.length}건</span>
        </div>
      </Card>

      <LedgerTools rows={all} />
      <Segmented
        aria-label="보기"
        className={styles.tabs}
        value={tab}
        onChange={setTab}
        options={[
          { value: "list", label: "내역" },
          { value: "analysis", label: "분석" },
        ]}
      />

      {tab === "list" ? (
        <>
          <div className={styles.filters}>
            <Segmented
              aria-label="유형"
              value={type}
              onChange={(v) => {
                setType(v);
                resetPage();
              }}
              options={[
                { value: "all", label: "전체" },
                { value: "out", label: "지출" },
                { value: "in", label: "수입" },
              ]}
            />
            <Field label="분류" hideLabel className={styles.selectField}>
              <select
                value={cat}
                onChange={(e) => {
                  setCat(e.target.value);
                  resetPage();
                }}
              >
                <option value="all">분류 전체</option>
                {index.categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="결제수단" hideLabel className={styles.selectField}>
              <select
                value={pay}
                onChange={(e) => {
                  setPay(e.target.value);
                  resetPage();
                }}
              >
                <option value="all">결제수단 전체</option>
                {index.payments.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="거래 검색"
              hideLabel
              className={styles.searchField}
              leading={<Icon name="search" size={16} />}
              trailing={
                q ? (
                  <IconButton
                    size="sm"
                    variant="ghost"
                    aria-label="검색어 지우기"
                    onClick={() => {
                      searchInput.current?.focus();
                      setQ("");
                      resetPage();
                    }}
                  >
                    <Icon name="x" size={14} />
                  </IconButton>
                ) : undefined
              }
            >
              <input
                ref={searchInput}
                type="search"
                placeholder="가게 이름, 거래 상대, 메모, 분류로 찾기"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  resetPage();
                }}
              />
            </Field>
          </div>

          <div className={styles.layout}>
            <Card as="section" padding="none" className={styles.listCard}>
              {pageItems.length === 0 ? (
                <EmptyState
                  title={
                    monthTxns.length === 0
                      ? `${monthLabel(month)}에는 기록이 없어요`
                      : "조건에 맞는 거래가 없어요"
                  }
                  description={
                    monthTxns.length === 0
                      ? "다른 달로 옮겨 보거나 새로 기록해 보세요."
                      : "다른 검색어나 필터로 찾아보세요."
                  }
                  action={
                    monthTxns.length > 0 ? (
                      <Button size="sm" onClick={() => {
                        resetFilters();
                        searchInput.current?.focus();
                      }}>
                        검색 및 필터 초기화
                      </Button>
                    ) : onAdd && (
                      <Button size="sm" onClick={() => onAdd()}>거래 기록하기</Button>
                    )
                  }
                />
              ) : (
                <>
                  <div className={styles.tableWrap}>
                    <table className={styles.table}>
                      <caption className={styles.srOnly}>
                        {monthLabel(month)} 거래 내역
                      </caption>
                      <thead>
                        <tr>
                          <th scope="col" className={styles.colDate}>
                            날짜
                          </th>
                          <th scope="col">내역</th>
                          <th scope="col" className={styles.colCat}>
                            분류
                          </th>
                          <th scope="col" className={styles.colPay}>
                            결제수단
                          </th>
                          <th scope="col" className={styles.colAmt}>
                            금액
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {pageRows.map(({ txn, dateLabel, firstOfDay }) => (
                          <TxnRow
                            key={txn.id}
                            txn={txn}
                            dateLabel={dateLabel}
                            firstOfDay={firstOfDay}
                            selected={active?.id === txn.id}
                            onSelect={setActiveId}
                          />
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <nav className={styles.pager} aria-label="페이지">
                    <span className={styles.pagerInfo}>
                      {pageStart + 1}–{pageStart + pageItems.length} /{" "}
                      {filtered.length}건
                    </span>
                    <div className={styles.pagerBtns}>
                      <Button
                        size="sm"
                        disabled={curPage === 0}
                        onClick={() => setPage(curPage - 1)}
                      >
                        <Icon name="chevronLeft" size={16} />
                        이전
                      </Button>
                      <Button
                        size="sm"
                        disabled={curPage >= pageCount - 1}
                        onClick={() => setPage(curPage + 1)}
                      >
                        다음
                        <Icon name="chevronRight" size={16} />
                      </Button>
                    </div>
                  </nav>
                </>
              )}
            </Card>

            <TxnDetail
              key={active?.id ?? "none"}
              txn={active}
              onAdd={onAdd}
              onEdit={onEditTxn}
              savingMemo={savingMemo}
              failedMemo={active ? failedMemos[active.id] : undefined}
              onSaveMemo={async (t, memo) => {
                setDetailError("");
                setSavingMemo(true);
                try {
                  await upsert({ ...t, memo, note: memo });
                  clearFailedMemo(t.id);
                  return true;
                } catch {
                  setFailedMemos((drafts) => ({ ...drafts, [t.id]: memo }));
                  setDetailError(`${t.label} 메모를 저장하지 못했어요. 다시 시도해 주세요.`);
                  return false;
                } finally {
                  setSavingMemo(false);
                }
              }}
              onDelete={async (t) => {
                setDetailError("");
                try {
                  await remove(t.id);
                  clearFailedMemo(t.id);
                  setActiveId((current) => current === t.id ? null : current);
                } catch {
                  setDetailError(`${t.label} 거래를 삭제하지 못했어요. 다시 시도해 주세요.`);
                }
              }}
            />
          </div>
        </>
      ) : (
        <>
          <MonthlyReport rows={all} month={month} />
          <TxnsAnalysis index={index} month={month} />
        </>
      )}
      {importOpen && (
        <TransactionImport onClose={() => setImportOpen(false)} onImported={showImportedMonth} />
      )}
    </div>
  );
}

export { TxnsPage };
