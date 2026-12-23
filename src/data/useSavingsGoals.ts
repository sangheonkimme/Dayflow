import { useCallback, useEffect, useRef, useState } from "react";
import { getDataSource, isCurrentRepository } from "@/data/source";
import { useLedgerRules } from "@/data/LedgerProvider";
import { supabase } from "@/lib/supabase";
import type { GoalInput, SavingsGoal } from "@/lib/savings";

const demo = new WeakMap<object, SavingsGoal[]>();
type Change = { goal?: SavingsGoal; values: GoalInput } | { goal: SavingsGoal; values?: never };

export function useSavingsGoals() {
  const { live, pro, today } = useLedgerRules();
  const repo = getDataSource().transactions;
  const db = live ? supabase : null;
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const load = useCallback(async () => {
    if (!db) return demo.get(repo) ?? [];
    const rows: SavingsGoal[] = [];
    while (isCurrentRepository(repo)) {
      const { data, error } = await db.from("savings_goals").select("id,name,target,saved,deadline")
        .order("created_at").order("id").range(rows.length, rows.length + 499);
      if (error) throw error;
      rows.push(...data);
      if (data.length < 500) break;
    }
    return rows;
  }, [db, repo]);

  useEffect(() => {
    let ignore = false;
    load().then((rows) => {
      if (!ignore && isCurrentRepository(repo)) setGoals(rows);
    }).catch(() => {
      if (!ignore) setError("저축 목표를 불러오지 못했어요. 다시 확인해 주세요.");
    }).finally(() => { if (!ignore) setBusy(false); });
    return () => { ignore = true; };
  }, [load, repo]);

  async function save(change?: Change) {
    if (busy || pending.current || !isCurrentRepository(repo)) return false;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (change) {
        const { goal, values } = change;
        if (!goal && (!values || (!pro && goals.length))) return false;
        if (db) {
          const table = db.from("savings_goals");
          // 다른 기기에서 이미 바꾼 잔액이나 목표를 이전 값으로 덮어쓰지 않는다.
          const query = goal ? (values ? table.update(values) : table.delete()).match({ ...goal })
            : table.insert(values!);
          const result = await query.select("id").single();
          if (result.error) throw result.error;
        } else {
          demo.set(repo, goal ? goals.flatMap((g) => g.id !== goal.id ? [g] : values ? [{ ...values, id: g.id }] : [])
            : [...goals, { ...values!, id: crypto.randomUUID() }]);
        }
      }
      if (!isCurrentRepository(repo)) return false;
      const rows = await load();
      if (!isCurrentRepository(repo)) return false;
      setGoals(rows);
      return true;
    } catch {
      setError("저축 목표가 변경됐거나 저장 결과를 확인할 수 없어요. 최신 목록을 다시 확인해 주세요.");
      return false;
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }
  return { goals, busy, error, save, today, pro };
}
