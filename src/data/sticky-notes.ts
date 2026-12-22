// ============================================================
// Sticky notes — seeds + selectors + hook
// ============================================================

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
// Hook (soft-cap 3)
// ─────────────────────────────────────────────
export const MAX_STICKIES = 3;

export function useStickyNotes(): RepositoryQueryView<StickyNote> {
  const view = useRepositoryQuery(getDataSource().stickyNotes);
  // 저장소는 생성 순서로 읽고 새 스티커를 끝에 추가한다. UUID는 정렬 키로 쓰지 않는다.
  const { data, upsert: rawUpsert, remove: rawRemove } = view;

  const upsert = useCallback<RepositoryQueryView<StickyNote>["upsert"]>(
    async (item) => {
      const exists = item.id != null && data.some((n) => n.id === item.id);
      if (!exists && data.length >= MAX_STICKIES) {
        throw new Error(`스티커는 최대 ${MAX_STICKIES}개까지 붙일 수 있어요.`);
      }
      return rawUpsert(item);
    },
    [data, rawUpsert],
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
    () => ({ ...view, data, upsert, remove }),
    [view, data, upsert, remove],
  );
}
