import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getDataSource, isCurrentRepository } from "@/data/source";
import { supabase } from "@/lib/supabase";
import { categoryKey, FREE_CATEGORIES, partyName, type CategoryRule } from "@/lib/ledger-automation";

type Change = Omit<CategoryRule, "id"> | { remove: string };
const demo = new WeakMap<object, CategoryRule[]>();

export function useCategoryRules(live: boolean, pro: boolean) {
  const db = live ? supabase : null;
  const repo = getDataSource().transactions;
  const [rules, setRules] = useState<CategoryRule[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const active = useMemo(() => new Map((pro ? rules : rules.slice(0, FREE_CATEGORIES))
    .map((r) => [categoryKey(r.kind, r.party), r.category])), [rules, pro]);

  const refresh = useCallback(async () => {
    if (!db) return demo.get(repo) ?? [];
    const loaded: CategoryRule[] = [];
    for (;;) {
      const page = await db.from("category_rules").select("id,kind,party,category")
        .order("created_at").order("id").range(loaded.length, loaded.length + 499);
      if (page.error) throw page.error;
      loaded.push(...page.data);
      if (page.data.length < 500 || !isCurrentRepository(repo)) return loaded;
    }
  }, [db, repo]);

  useEffect(() => {
    let ignore = false;
    refresh().then((rows) => {
      if (!ignore && isCurrentRepository(repo)) setRules(rows);
    }).catch(() => {
      if (!ignore) setError("자동 분류를 불러오지 못했어요. 새로고침해 주세요.");
    }).finally(() => { if (!ignore) setBusy(false); });
    return () => { ignore = true; };
  }, [repo, refresh]);

  async function change(input: Change) {
    if (busy || pending.current || !isCurrentRepository(repo)) return false;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if ("remove" in input) {
        if (db) {
          const result = await db.from("category_rules").delete().eq("id", input.remove).select("id").single();
          if (result.error) throw result.error;
        } else demo.set(repo, rules.filter((r) => r.id !== input.remove));
      } else {
        const party = partyName(input.party);
        if (!party) {
          setError("마스킹되지 않은 상대방이나 가맹점 이름을 입력해 주세요.");
          return false;
        }
        const rule = { ...input, party };
        const existing = rules.find((r) => r.kind === input.kind && r.party === party);
        if (!pro && rules.length >= FREE_CATEGORIES && !active.has(categoryKey(input.kind, party))) {
          setError("무료 플랜은 자동 분류를 5개까지 사용할 수 있어요.");
          return false;
        }
        if (db) {
          const table = db.from("category_rules");
          const result = await (existing ? table.update({ category: rule.category }).eq("id", existing.id)
            : table.insert(rule)).select("id").single();
          if (result.error) throw result.error;
        } else demo.set(repo, existing ? rules.map((r) => r === existing ? { ...r, ...rule } : r)
          : [...rules, { ...rule, id: crypto.randomUUID() }]);
      }
      if (!isCurrentRepository(repo)) return false;
      const next = await refresh();
      if (!isCurrentRepository(repo)) return false;
      setRules(next);
      return true;
    } catch {
      setError("자동 분류 저장 결과를 확인하지 못했어요. 새로고침 후 확인해 주세요.");
      return false;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return { rules, active, busy, error, change };
}
