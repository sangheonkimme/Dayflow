import { useMemo } from "react";
import { useEvents } from "@/data/events";
import { useMemos } from "@/data/memos";
import { matchesEvent, matchesMemo, matchesTransaction } from "@/data/recordSearch";
import { useTransactions } from "@/data/transactions";

/** 정규화한 검색어와 각 목록이 바뀔 때만 필터링한다. 더 보기 개수는 화면에서 관리한다. */
export function useRecordSearch(query: string, order: "source" | "newest" = "source") {
  const { all: transactions } = useTransactions();
  const { data: events } = useEvents();
  const { all: memos } = useMemos();

  const txnHits = useMemo(() => {
    if (!query) return [];
    const hits = transactions.filter((txn) => matchesTransaction(query, txn));
    return order === "newest"
      ? hits.sort((a, b) => b.date.localeCompare(a.date) || (b.time ?? "").localeCompare(a.time ?? ""))
      : hits;
  }, [transactions, query, order]);

  const eventHits = useMemo(() => {
    if (!query) return [];
    const hits = events.filter((event) => matchesEvent(query, event));
    return order === "newest" ? hits.sort((a, b) => b.date.localeCompare(a.date)) : hits;
  }, [events, query, order]);

  const memoHits = useMemo(
    () => query ? memos.filter((memo) => matchesMemo(query, memo)) : [],
    [memos, query],
  );
  return { txnHits, eventHits, memoHits };
}
