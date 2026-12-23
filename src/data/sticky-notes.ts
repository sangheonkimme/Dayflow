// ============================================================
// Sticky notes — seeds + selectors + hook
// ============================================================

import { useUserPlan } from "@/data/plan/useUserPlan";
import { stickyQuota } from "@/data/plan/sticky-limit";
import { useDataModeStore } from "@/store/dataMode";
import { usePreferencesStore } from "@/store/preferences";
import { useMemo, useCallback } from "react";
import type { StickyColor, StickyNote } from "@/types";
import { formatDateTimeShort, getRelativeDateLabel } from "@/lib/date";
import { getDataSource } from "@/data/source";
import {
  useRepositoryQuery,
  type RepositoryQueryView,
} from "@/data/useRepositoryQuery";

export const STICKY_COLORS: ReadonlyArray<{ value: StickyColor; label: string }> = [
  { value: "yellow", label: "노랑" },
  { value: "pink", label: "분홍" },
  { value: "blue", label: "파랑" },
];

const todayIso = () => new Date().toISOString();
const yesterdayIso = () =>
  new Date(Date.now() - 86_400_000).toISOString();

export const STICKY_NOTE_SEEDS: StickyNote[] = [
  {
    id: 1,
    color: "yellow",
    title: "오늘의 목표",
    emoji: "✨",
    text: "디자인 시안 마무리하고\n팀에 공유하기 — 6시 전!",
    date: todayIso(),
    author: "나",
  },
  {
    id: 2,
    color: "pink",
    title: "감사 메모",
    emoji: "💌",
    text: "민수씨가 도와준 거\n잊지 말고 답례하기.\n커피 한 잔 어때?",
    date: yesterdayIso(),
    author: "나",
  },
  {
    id: 3,
    color: "blue",
    title: "내일 회의 준비",
    emoji: "📋",
    text: "· 디자인 시안 3개\n· 카피 초안 정리\n· 일정표 출력",
    date: todayIso(),
    author: "나",
  },
];

// ─────────────────────────────────────────────
// Derived display selectors
// ─────────────────────────────────────────────
export function stickyDateLabel(
  note: Pick<StickyNote, "date"> & { updatedAt?: string },
): string {
  // ISO 면 절대 표기("5월 9일 14:32"), 그 외엔 raw 라벨/상대 라벨로 fallback.
  const iso = note.updatedAt ?? note.date;
  if (iso && !Number.isNaN(Date.parse(iso))) return formatDateTimeShort(iso);
  if (note.date) return note.date;
  if (note.updatedAt) return getRelativeDateLabel(note.updatedAt);
  return "오늘";
}

export function stickyAuthorLabel(
  note: Pick<StickyNote, "author">,
  authProfileName?: string,
): string {
  return note.author ?? authProfileName ?? "나";
}

// ─────────────────────────────────────────────
// 새 스티커만 한도를 적용한다. 다운그레이드 후에도 기존 항목은 편집할 수 있다.
export function useStickyNotes() {
  const repo = getDataSource().stickyNotes;
  const view = useRepositoryQuery(repo);
  const mode = useDataModeStore((state) => state.mode);
  const plan = useUserPlan();
  const tier = mode === "live" && plan.isPro && !plan.isError ? "pro" : "free";
  const { data, upsert: rawUpsert, remove: rawRemove } = view;
  const quota = useMemo(() => stickyQuota(data.length, tier), [data.length, tier]);

  const upsert = useCallback<RepositoryQueryView<StickyNote>["upsert"]>(
    async (item) => {
      const current = repo.store.getSnapshot();
      const exists = item.id != null && current.some((n) => n.id === item.id);
      const latest = stickyQuota(current.length, tier);
      if (!exists && !latest.canAdd) throw new Error(latest.message);
      return rawUpsert(item);
    },
    [repo, tier, rawUpsert],
  );

  const remove = useCallback<RepositoryQueryView<StickyNote>["remove"]>(async (id) => {
    await rawRemove(id);
    const { tweaks, setTweak } = usePreferencesStore.getState();
    const sizes = { ...tweaks.stickySizes };
    if (!sizes["desktop-" + id] && !sizes["mobile-" + id]) return;
    delete sizes["desktop-" + id];
    delete sizes["mobile-" + id];
    setTweak("stickySizes", sizes);
  }, [rawRemove]);

  return useMemo(
    () => ({ ...view, data, upsert, remove, quota }),
    [view, data, upsert, remove, quota],
  );
}
