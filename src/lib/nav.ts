// 사이드바/검색/홈에서 공유하는 라우팅 키 ↔ 경로 매핑.
// crop/pdf 는 공개 도구 셸(/tools/*), 그 외는 /dashboard/* 하위.

/** 사이드바가 "현재 위치"로 표시할 수 있는 키. */
export const NAV_KEYS = [
  "home",
  "txns",
  "subs",
  "calendar",
  "memo",
  "salary",
  "loan",
  "crop",
  "pdf",
  "settings",
] as const;
export type NavKey = (typeof NAV_KEYS)[number];

// 사이드바 항목은 없지만 다른 항목으로 보여야 하는 경로.
// - ledger: 가계부는 거래(/dashboard/txns)로 합쳐진다(명세 §5.1).
// - cash: 대출 이자 계산기의 옛 경로.
const PATH_ALIASES: Readonly<Record<string, NavKey>> = {
  ledger: "txns",
  cash: "loan",
};

function isNavKey(value: string): value is NavKey {
  return (NAV_KEYS as readonly string[]).includes(value);
}

export function navKeyToHref(key: string): string {
  if (key === "home") return "/dashboard";
  if (key === "crop" || key === "pdf") return `/tools/${key}`;
  return `/dashboard/${key}`;
}

/** 경로 → 사이드바 현재 항목 키. 해당 항목이 없으면 null. */
export function pathToNavKey(pathname: string | null | undefined): NavKey | null {
  const [root, seg] = (pathname ?? "").split("/").filter(Boolean);
  if (root === "tools") return seg === "crop" || seg === "pdf" ? seg : null;
  if (root !== "dashboard") return null;
  if (!seg) return "home";
  const key = PATH_ALIASES[seg] ?? seg;
  return isNavKey(key) ? key : null;
}
