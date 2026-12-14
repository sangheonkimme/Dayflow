"use client";

import { useMemo, useState } from "react";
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
  formatAmount,
} from "@/components/ui";
import { DOW, toLocalYmd } from "@/lib/date";
import { ReceiptUploadModal } from "@/screens/ledger/ReceiptUploadModal";
import { useTransactions } from "@/data/transactions";
import type { Txn, TxnDraft } from "@/types";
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

// ── 월 키 helper ("YYYY-MM") ─────────────────────────────
const monthKeyOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

function shiftMonth(key: string, delta: number): string {
  const [y, m] = key.split("-").map(Number);
  return monthKeyOf(new Date(y, m - 1 + delta, 1));
}

function monthLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  return `${y}년 ${m}월`;
}

function sortTxns(list: readonly Txn[]): Txn[] {
  return [...list].sort((a, b) => {
    const d = b.date.localeCompare(a.date);
    if (d !== 0) return d;
    return (b.time ?? "").localeCompare(a.time ?? "");
  });
}

function sumByType(list: readonly Txn[]) {
  let income = 0;
  let expense = 0;
  for (const t of list) {
    if (t.type === "in") income += Math.abs(t.amount);
    else expense += Math.abs(t.amount);
  }
  return { income, expense };
}

function dayLabel(date: string, today: string, yesterday: string): string {
  const md = date.slice(5).replace("-", ".");
  if (date === today) return `오늘 ${md}`;
  if (date === yesterday) return `어제 ${md}`;
  const [y, m, d] = date.split("-").map(Number);
  return `${md} ${DOW[new Date(y, m - 1, d).getDay()]}`;
}

// ── CSV 내보내기 ─────────────────────────────────────────
function csvCell(v: string | number | undefined): string {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadCsv(list: readonly Txn[], month: string) {
  const head = ["날짜", "시간", "내역", "메모", "분류", "결제수단", "유형", "금액"];
  const rows = list.map((t) => [
    t.date,
    t.time ?? "",
    t.label,
    t.note ?? "",
    t.cat ?? "",
    t.pay ?? "",
    t.type === "in" ? "수입" : "지출",
    t.type === "in" ? Math.abs(t.amount) : -Math.abs(t.amount),
  ]);
  const body = [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\n");
  // 엑셀이 한글을 깨뜨리지 않도록 BOM 을 붙인다.
  const blob = new Blob(["﻿" + body], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `dayflow-거래-${month}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ============================================================
function TxnsPage({ onAdd, onEditTxn }: TxnsPageProps) {
  const { all, upsert, remove } = useTransactions();
  const [month, setMonth] = useState(() => monthKeyOf(new Date()));
  const [tab, setTab] = useState<Tab>("list");
  const [type, setType] = useState<TypeFilter>("all");
  const [cat, setCat] = useState("all");
  const [pay, setPay] = useState("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [activeId, setActiveId] = useState<Txn["id"] | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);

  const monthTxns = useMemo(
    () => sortTxns(all.filter((t) => t.date.startsWith(month))),
    [all, month],
  );
  const totals = useMemo(() => sumByType(monthTxns), [monthTxns]);

  const allCats = useMemo(
    () =>
      Array.from(
        new Set(all.map((t) => t.cat).filter((c): c is string => !!c)),
      ).sort((a, b) => a.localeCompare(b, "ko")),
    [all],
  );
  const allPays = useMemo(
    () =>
      Array.from(
        new Set(all.map((t) => t.pay).filter((p): p is string => !!p)),
      ).sort((a, b) => a.localeCompare(b, "ko")),
    [all],
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return monthTxns.filter((t) => {
      if (type !== "all" && t.type !== type) return false;
      if (cat !== "all" && t.cat !== cat) return false;
      if (pay !== "all" && t.pay !== pay) return false;
      if (needle) {
        const hay = [t.label, t.note, t.memo, t.cat, t.pay]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [monthTxns, q, type, cat, pay]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const curPage = Math.min(page, pageCount - 1);
  const pageStart = curPage * PAGE_SIZE;
  const pageItems = filtered.slice(pageStart, pageStart + PAGE_SIZE);

  const active =
    (activeId != null && filtered.find((t) => t.id === activeId)) ||
    pageItems[0] ||
    null;

  // 필터·달이 바뀌면 첫 페이지로.
  const resetPage = () => setPage(0);
  const changeMonth = (delta: number) => {
    setMonth((m) => shiftMonth(m, delta));
    setActiveId(null);
    resetPage();
  };

  const now = new Date();
  const today = toLocalYmd(now);
  const yesterday = toLocalYmd(
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1),
  );

  return (
    <div data-screen-label="07 거래" className={styles.page}>
      <PageHeader
        title="거래"
        actions={
          <>
            <Button
              onClick={() => downloadCsv(filtered, month)}
              disabled={filtered.length === 0}
            >
              <Icon name="download" size={16} />
              CSV 내보내기
            </Button>
            <Button onClick={() => setReceiptOpen(true)}>
              <Icon name="receipt" size={16} />
              영수증 첨부
            </Button>
            <Button variant="primary" onClick={() => onAdd?.()}>
              <Icon name="plus" size={16} />
              기록 추가
            </Button>
          </>
        }
      >
        <div className={styles.monthNav}>
          <IconButton
            size="sm"
            aria-label="이전 달"
            onClick={() => changeMonth(-1)}
          >
            <Icon name="chevronLeft" />
          </IconButton>
          <span className={styles.monthLabel} aria-live="polite">
            {monthLabel(month)}
          </span>
          <IconButton
            size="sm"
            aria-label="다음 달"
            onClick={() => changeMonth(1)}
          >
            <Icon name="chevronRight" />
          </IconButton>
        </div>
      </PageHeader>

      <section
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
      </section>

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
                {allCats.map((c) => (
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
                {allPays.map((p) => (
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
                type="search"
                placeholder="가게 이름, 메모, 분류로 찾기"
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
                        {pageItems.map((t, i) => {
                          const firstOfDay =
                            i === 0 || pageItems[i - 1].date !== t.date;
                          const selected = active?.id === t.id;
                          return (
                            <tr
                              key={t.id}
                              className={[
                                styles.row,
                                firstOfDay ? styles.dayStart : "",
                                selected ? styles.selected : "",
                              ].join(" ")}
                            >
                              <td className={styles.cellDate}>
                                {firstOfDay ? (
                                  dayLabel(t.date, today, yesterday)
                                ) : (
                                  <span className={styles.srOnly}>
                                    {dayLabel(t.date, today, yesterday)}
                                  </span>
                                )}
                              </td>
                              <th scope="row" className={styles.cellLabel}>
                                <button
                                  type="button"
                                  className={styles.rowBtn}
                                  aria-pressed={selected}
                                  onClick={() => setActiveId(t.id)}
                                >
                                  <span className={styles.label}>
                                    {t.label}
                                  </span>
                                  {t.note && (
                                    <span className={styles.note}>
                                      {t.note}
                                    </span>
                                  )}
                                </button>
                              </th>
                              <td>{t.cat}</td>
                              <td className={styles.cellPay}>{t.pay}</td>
                              <td className={styles.cellAmt}>
                                <Amount
                                  value={t.amount}
                                  type={t.type === "in" ? "in" : "out"}
                                />
                              </td>
                            </tr>
                          );
                        })}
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
              onReceipt={() => setReceiptOpen(true)}
              onSaveMemo={(t, memo) => upsert({ ...t, memo })}
              onDelete={(t) => {
                setActiveId(null);
                return remove(t.id);
              }}
            />
          </div>
        </>
      ) : (
        <TxnsAnalysis all={all} month={month} monthTxns={monthTxns} />
      )}

      <ReceiptUploadModal
        open={receiptOpen}
        onClose={() => setReceiptOpen(false)}
      />
    </div>
  );
}

// ============================================================
// 상세 패널 — 선택한 거래 (복제 · 삭제 · 수정 · 메모 · 영수증)
// ============================================================
interface TxnDetailProps {
  txn: Txn | null;
  onAdd?: (prefill?: TxnDraft) => void;
  onEdit?: (txn: Txn) => void;
  onReceipt: () => void;
  onSaveMemo: (txn: Txn, memo: string) => unknown;
  onDelete: (txn: Txn) => unknown;
}

function TxnDetail({
  txn,
  onAdd,
  onEdit,
  onReceipt,
  onSaveMemo,
  onDelete,
}: TxnDetailProps) {
  const [memo, setMemo] = useState(txn?.memo ?? "");
  const [confirmDel, setConfirmDel] = useState(false);

  if (!txn) {
    return (
      <Card as="aside" className={styles.detail} aria-label="선택한 거래">
        <EmptyState compact title="거래를 고르면 자세히 보여요" />
      </Card>
    );
  }

  const isIn = txn.type === "in";

  return (
    <Card as="aside" className={styles.detail} aria-label="선택한 거래">
      <div className={styles.detailHead}>
        <span className={styles.detailName}>
          {txn.label}
          {txn.note ? ` · ${txn.note}` : ""}
        </span>
        <Amount
          value={txn.amount}
          type={isIn ? "in" : "out"}
          size="2xl"
          className={styles.detailAmt}
        />
      </div>

      <dl className={styles.detailRows}>
        <dt>일시</dt>
        <dd>
          {txn.date.replace(/-/g, ".")}
          {txn.time ? ` ${txn.time}` : ""}
        </dd>
        <dt>유형</dt>
        <dd>{isIn ? "수입" : "지출"}</dd>
        <dt>분류</dt>
        <dd>{txn.cat || "—"}</dd>
        <dt>결제수단</dt>
        <dd>{txn.pay || "—"}</dd>
        {!isIn && (
          <>
            <dt>고정/변동</dt>
            <dd>{txn.pay === "자동이체" ? "고정 지출" : "변동 지출"}</dd>
          </>
        )}
      </dl>

      <Field label="메모">
        <textarea
          rows={3}
          value={memo}
          placeholder="이 거래에 남길 말"
          onChange={(e) => setMemo(e.target.value)}
          onBlur={() => {
            if (memo !== (txn.memo ?? "")) onSaveMemo(txn, memo);
          }}
        />
      </Field>

      <Button block onClick={onReceipt}>
        <Icon name="receipt" size={16} />
        영수증 첨부하기
      </Button>

      {confirmDel ? (
        <div className={styles.detailActions} role="group" aria-label="삭제 확인">
          <span className={styles.confirmText}>정말 삭제할까요?</span>
          <Button size="sm" onClick={() => setConfirmDel(false)}>
            아니요
          </Button>
          <Button
            size="sm"
            variant="danger"
            onClick={() => {
              setConfirmDel(false);
              void onDelete(txn);
            }}
          >
            삭제
          </Button>
        </div>
      ) : (
        <div className={styles.detailActions}>
          <Button
            onClick={() =>
              onAdd?.({
                ...txn,
                id: undefined,
                date: toLocalYmd(new Date()),
                label: `${txn.label} (복제)`,
              })
            }
          >
            <Icon name="copy" size={16} />
            복제
          </Button>
          <Button variant="danger" onClick={() => setConfirmDel(true)}>
            <Icon name="trash" size={16} />
            삭제
          </Button>
          <Button
            variant="primary"
            className={styles.pushRight}
            onClick={() => onEdit?.(txn)}
          >
            <Icon name="edit" size={16} />
            수정
          </Button>
        </div>
      )}
    </Card>
  );
}

// ============================================================
// 분석 탭 — 월별 추이(선택한 달까지 12개월) + 분류별 지출(선택한 달)
// ============================================================
const MAN = 10_000;

function TxnsAnalysis({
  all,
  month,
  monthTxns,
}: {
  all: readonly Txn[];
  month: string;
  monthTxns: readonly Txn[];
}) {
  const trend = useMemo(() => {
    const buckets = Array.from({ length: 12 }, (_, i) => {
      const key = shiftMonth(month, i - 11);
      return { key, m: Number(key.slice(5)), income: 0, expense: 0 };
    });
    const byKey = new Map(buckets.map((b) => [b.key, b]));
    for (const t of all) {
      const b = byKey.get(t.date.slice(0, 7));
      if (!b) continue;
      if (t.type === "in") b.income += Math.abs(t.amount);
      else b.expense += Math.abs(t.amount);
    }
    return buckets;
  }, [all, month]);

  const maxV = Math.max(1, ...trend.flatMap((b) => [b.income, b.expense]));

  const cats = useMemo(() => {
    const byCat = new Map<string, number>();
    let total = 0;
    for (const t of monthTxns) {
      if (t.type === "in") continue;
      const c = t.cat || "기타";
      const amt = Math.abs(t.amount);
      byCat.set(c, (byCat.get(c) ?? 0) + amt);
      total += amt;
    }
    const rows = [...byCat.entries()]
      .map(([name, amount]) => ({
        name,
        amount,
        pct: total > 0 ? (amount / total) * 100 : 0,
      }))
      .sort((a, b) => b.amount - a.amount);
    return { rows, total };
  }, [monthTxns]);

  const maxCat = cats.rows[0]?.amount ?? 1;
  const first = trend[0];
  const rangeLabel = `${monthLabel(first.key)} – ${monthLabel(month)}`;

  return (
    <div className={styles.analysis}>
      <Card
        as="section"
        heading="월별 추이"
        className={styles.trendCard}
        actions={
          <div className={styles.legend} aria-hidden="true">
            <span className={styles.legendItem}>
              <span className={`${styles.swatch} ${styles.swatchIn}`} />
              수입
            </span>
            <span className={styles.legendItem}>
              <span className={`${styles.swatch} ${styles.swatchOut}`} />
              지출
            </span>
          </div>
        }
      >
        <p className={styles.cardSub}>{rangeLabel} · 단위 만원</p>
        <ul className={styles.chart}>
          {trend.map((b) => {
            const isCur = b.key === month;
            const inMan = Math.round(b.income / MAN);
            const outMan = Math.round(b.expense / MAN);
            return (
              <li
                key={b.key}
                className={`${styles.chartCol} ${isCur ? styles.chartCur : ""}`}
              >
                <span className={styles.srOnly}>
                  {monthLabel(b.key)} 수입 {formatAmount(b.income)}, 지출{" "}
                  {formatAmount(b.expense)}
                </span>
                <div className={styles.chartBars} aria-hidden="true">
                  <div className={styles.barSlot}>
                    {inMan > 0 && (
                      <span className={styles.barValue}>
                        {inMan.toLocaleString("ko-KR")}
                      </span>
                    )}
                    <span
                      className={`${styles.bar} ${styles.barIn}`}
                      style={{ height: `${(b.income / maxV) * 100}%` }}
                    />
                  </div>
                  <div className={styles.barSlot}>
                    {outMan > 0 && (
                      <span className={styles.barValue}>
                        {outMan.toLocaleString("ko-KR")}
                      </span>
                    )}
                    <span
                      className={`${styles.bar} ${styles.barOut}`}
                      style={{ height: `${(b.expense / maxV) * 100}%` }}
                    />
                  </div>
                </div>
                <span className={styles.chartAxis} aria-hidden="true">
                  {b.m === 1 || b === first
                    ? `${b.key.slice(2, 4)}년 ${b.m}월`
                    : `${b.m}월`}
                </span>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card as="section" heading="분류별 지출" className={styles.catCard}>
        <p className={styles.cardSub}>
          {monthLabel(month)} · 총 {formatAmount(cats.total)}
        </p>
        {cats.rows.length === 0 ? (
          <EmptyState compact title="이 달에는 지출이 없어요" />
        ) : (
          <ul className={styles.catList}>
            {cats.rows.map((c) => (
              <li key={c.name} className={styles.catRow}>
                <span className={styles.catName}>{c.name}</span>
                <span className={styles.catPct}>{c.pct.toFixed(1)}%</span>
                <Amount value={c.amount} className={styles.catAmt} />
                <span className={styles.catTrack} aria-hidden="true">
                  <span
                    className={styles.catFill}
                    style={{ width: `${(c.amount / maxCat) * 100}%` }}
                  />
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

export { TxnsPage };
