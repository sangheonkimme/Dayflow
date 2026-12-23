import { useLedgerRules } from "@/data/LedgerProvider";
import { useCallback, useRef, useState } from "react";
import { getDataSource, isCurrentRepository } from "@/data/source";
import { importSummary, readStatement, reviewStatement, type ImportRow } from "@/lib/transaction-import";
import type { Txn } from "@/types";

export function useTransactionImport() {
  const { categories } = useLedgerRules();
  const [repo] = useState(() => getDataSource().transactions);
  const [text, setText] = useState("");
  const [review, setReview] = useState<ReturnType<typeof reviewStatement>>();
  const [saved, setSaved] = useState<Txn[]>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // 미리보기에서 선택이나 입력을 바꿨는지. 나가기 전에 확인을 받는 데 쓴다.
  const [dirty, setDirty] = useState(false);
  const pending = useRef(false);
  const summary = importSummary(review?.rows ?? []);

  async function run(work: () => Promise<void>, fallback?: string) {
    if (pending.current || !isCurrentRepository(repo)) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (reason) {
      setError(fallback ?? (reason instanceof Error ? reason.message : "내역을 읽지 못했어요."));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function analyze(file?: File) {
    return run(async () => {
      const input = file ? await readStatement(file) : text;
      if (!isCurrentRepository(repo)) return;
      setText(input);
      setReview(reviewStatement(input, repo.store.getSnapshot(), categories.active));
      setDirty(false);
    });
  }

  const changeRows = useCallback((update: (row: ImportRow) => ImportRow) => {
    setReview((prev) => prev && { ...prev, rows: prev.rows.map(update) });
    setDirty(true);
  }, []);

  function save() {
    if (summary.invalid || !summary.items.length || saved) return;
    return run(async () => {
      const items = await repo.importMany(summary.items);
      if (!isCurrentRepository(repo)) return;
      setSaved(items);
      setReview(undefined);
      setDirty(false);
      setText("");
    }, "저장 결과를 확인하지 못했어요. 다시 시도하거나 새로고침 후 거래 내역을 확인해 주세요.");
  }

  function undo() {
    if (!saved) return;
    return run(async () => {
      await repo.undoImport(saved);
      if (isCurrentRepository(repo)) setSaved([]);
    }, "되돌리기를 완료하지 못했어요. 남은 거래를 다시 되돌려 주세요.");
  }

  return {
    text, setText, review, saved, busy: busy || categories.busy, dirty,
    error: error || (review ? categories.error : ""), setError, summary, analyze, save, undo, changeRows,
    back: () => { setError(""); setReview(undefined); setDirty(false); },
  };
}
