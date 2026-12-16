import { memoPlainText } from "@/data/memos";
import { matchesMemo } from "@/data/recordSearch";
import type { MemoDoc } from "@/types";

export type MemoSort = "updated" | "title";

export function filterMemos(
  memos: readonly MemoDoc[],
  folder: string,
  search: string,
  sort: MemoSort,
): MemoDoc[] {
  const query = search.trim().toLowerCase();
  const tag = query.startsWith("#") && query.length > 1 ? query.slice(1) : undefined;

  return memos.filter((memo) => {
    const inFolder = folder === "starred" ? memo.starred : folder === "all" || memo.folder === folder;
    if (!inFolder) return false;
    if (tag) return memo.tags.some((value) => value.toLowerCase() === tag);
    return !query || matchesMemo(query, memo);
  }).sort((a, b) => {
    if (sort === "title") return a.title.localeCompare(b.title, "ko");
    return Number(b.pinned) - Number(a.pinned);
  });
}

export function quickMemoResults(memos: readonly MemoDoc[], search: string): MemoDoc[] {
  const query = search.trim().toLowerCase();
  if (!query) {
    return [...memos].sort((a, b) => (
      (Number(b.starred) - Number(a.starred)) || (Number(b.pinned) - Number(a.pinned))
    )).slice(0, 8);
  }

  // 제목 앞부분, 제목 중간, 태그, 본문 순으로 가중치를 준다.
  const matches: Array<{ memo: MemoDoc; score: number }> = [];
  for (const memo of memos) {
    const title = memo.title.toLowerCase();
    const titleScore = title.startsWith(query) ? 30 : title.includes(query) ? 20 : 0;
    const tagScore = memo.tags.some((tag) => tag.toLowerCase().includes(query)) ? 10 : 0;
    const bodyScore = memoPlainText(memo.body).toLowerCase().includes(query) ? 5 : 0;
    const score = titleScore + tagScore + bodyScore;
    if (score > 0) matches.push({ memo, score });
  }
  return matches.sort((a, b) => b.score - a.score)
    .slice(0, 12)
    .map(({ memo }) => memo);
}
