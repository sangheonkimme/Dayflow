import { navKeyToHref, pathToNavKey, type NavKey } from "@/lib/nav";

export type MobileTab = "home" | "ledger" | "calendar" | "memo";
type MobileStackRoute = "menu" | "subs" | "profile" | "theme" | "salary" | "loan";
export type MobileRoute = MobileTab | MobileStackRoute;

const TABS: readonly MobileRoute[] = ["home", "ledger", "calendar", "memo"];
const ROUTES: Partial<Record<NavKey, MobileRoute>> = {
  home: "home",
  txns: "ledger",
  calendar: "calendar",
  memo: "memo",
  subs: "subs",
  settings: "profile",
  salary: "salary",
  loan: "loan",
};

export function mobileLocation(
  pathname: string | null,
  searchParams: Pick<URLSearchParams, "get">,
  fallbackTab: MobileTab = "home",
): { tab: MobileTab; stackTop?: MobileStackRoute; memoId?: string } {
  const key = pathToNavKey(pathname);
  const route = (key && ROUTES[key]) || fallbackTab;
  if (isTab(route)) {
    const stackTop = searchParams.get("mobile") === "menu" ? "menu" : undefined;
    const memoId = route === "memo" && !stackTop ? searchParams.get("id") : null;
    return memoId ? { tab: route, memoId } : { tab: route, stackTop };
  }
  const stackTop =
    route === "profile" && searchParams.get("tab") === "appearance" ? "theme" : route;
  return { tab: fallbackTab, stackTop };
}

function isTab(route: MobileRoute): route is MobileTab {
  return TABS.includes(route);
}

export function mobileRouteHref(route: MobileRoute, tab: MobileTab): string {
  if (route === "menu") return `${navKeyToHref(tab === "ledger" ? "txns" : tab)}?mobile=menu`;
  if (route === "theme") return `${navKeyToHref("settings")}?tab=appearance`;
  if (route === "profile") return navKeyToHref("settings");
  return navKeyToHref(route === "ledger" ? "txns" : route);
}

export function mobileBackHref(tab: MobileTab, stackTop: MobileStackRoute): string {
  return mobileRouteHref(stackTop === "menu" ? tab : "menu", tab);
}

export function mobileMemoHref(id: string | number): string {
  return `${navKeyToHref("memo")}?${new URLSearchParams({ id: String(id) })}`;
}

export function mobileMemoListHref(search: string, hash = ""): string {
  const params = new URLSearchParams(search);
  params.delete("id");
  const query = params.size ? `?${params}` : "";
  return `${navKeyToHref("memo")}${query}${hash}`;
}
