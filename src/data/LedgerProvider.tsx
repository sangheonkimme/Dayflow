import { useCategoryRules } from "./useCategoryRules";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { getDataSource, isCurrentRepository } from "@/data/source";
import { appendImportedTransactions } from "@/data/source/transaction-import";
import { useUserPlan } from "@/data/plan/useUserPlan";
import { supabase } from "@/lib/supabase";
import { FREE_RULES, postDemoRules, type LedgerRule, type RuleInput } from "@/lib/ledger-rules";
import { useToday } from "@/hooks/useToday";
import { toLocalYmd } from "@/lib/date";
import type { Txn } from "@/types";

type Change = { add: RuleInput } | { id: string; amount?: number };
const demo = new WeakMap<object, LedgerRule[]>();
const Context = createContext<ReturnType<typeof useRules> | null>(null);

function useRules(live: boolean) {
  const repo = getDataSource().transactions;
  const db = live ? supabase : null;
  const plan = useUserPlan();
  const pro = !!db && plan.isPro && !plan.isError;
  const today = toLocalYmd(useToday());
  const [rules, setRules] = useState<LedgerRule[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const running = useRef(false);
  const run = useCallback(async (change?: Change) => {
    if (running.current || !isCurrentRepository(repo)) return false;
    running.current = true;
    setBusy(true);
    setError("");
    let written = false;
    try {
      let current = db ? rules : demo.get(repo) ?? [];
      if (change && "add" in change) {
        const input = change.add;
        const group = current.filter((r) => (r.kind === "budget") === (input.kind === "budget"));
        if (!pro && group.length >= FREE_RULES) throw new Error("limit");
        if (group.some((r) => input.kind === "budget" ? r.category === input.category :
          r.kind === input.kind && r.billing_day === input.billing_day && r.label.toLowerCase() === input.label.toLowerCase())) {
          throw new Error("duplicate");
        }
        if (db) {
          const { error } = await db.from("ledger_rules").insert(input);
          if (error) throw new Error(error.code === "23505" ? "duplicate" : error.code);
        } else current = [...current, { ...input, id: crypto.randomUUID() }];
      } else if (change) {
        if (db) {
          const table = db.from("ledger_rules");
          const query = change.amount ? table.update({ amount: change.amount }) : table.delete();
          const { error } = await query.eq("id", change.id).select("id").single();
          if (error) throw error;
        } else current = change.amount ? current.map((r) => r.id === change.id ? { ...r, amount: change.amount! } : r)
          : current.filter((r) => r.id !== change.id);
      }
      written = !!change;
      if (!isCurrentRepository(repo)) return false;
      if (db) {
        const result = await db.rpc("post_due_ledger_rules", {});
        if (result.error) throw result.error;
        if (!isCurrentRepository(repo)) return false;
        appendImportedTransactions(repo.store, result.data as unknown as Txn[]);
        const fetched: LedgerRule[] = [];
        for (;;) {
          const page = await db.from("ledger_rules").select("id,kind,label,amount,category,billing_day,next_month")
            .order("created_at").order("id").range(fetched.length, fetched.length + 499);
          if (page.error) throw page.error;
          if (!isCurrentRepository(repo)) return false;
          fetched.push(...page.data);
          if (page.data.length < 500) break;
        }
        current = fetched;
      } else {
        const { updated, posted } = postDemoRules(current, repo.store.getSnapshot(), today);
        current = updated;
        demo.set(repo, current);
        if (posted.length) appendImportedTransactions(repo.store, posted);
      }
      setRules(current);
      return true;
    } catch (reason) {
      const msg = reason instanceof Error ? reason.message : "";
      setError(msg === "duplicate" ? "이미 등록한 항목이에요. 기존 항목의 금액을 수정해 주세요." :
        msg === "limit" ? "무료 플랜은 종류별로 3개까지 등록할 수 있어요." :
        written ? "저장은 됐지만 새 내역을 불러오지 못했어요. 다시 확인해 주세요." :
        "거래 규칙을 확인하지 못했어요. 새로고침 후 다시 확인해 주세요.");
      return written;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [db, repo, today, pro, rules]);

  const refresh = useRef(run);
  useEffect(() => { refresh.current = run; }, [run]);
  useEffect(() => { void refresh.current(); }, [today, repo, pro]);
  const categories = useCategoryRules(live, pro);
  return { rules, busy, error, run, pro, today, categories, live };
}

export function LedgerProvider({ children, live }: { children: ReactNode; live: boolean }) {
  const value = useRules(live);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useLedgerRules() {
  const value = useContext(Context);
  if (!value) throw new Error("LedgerProvider missing");
  return value;
}
