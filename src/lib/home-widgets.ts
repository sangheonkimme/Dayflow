export const widgetNames = {
  budget: "예산", upcoming: "다가오는 일", board: "내 보드", recent: "최근 거래",
  tasks: "오늘 할 일", calendar: "미니 캘린더", sticky: "스티커 메모", log: "일일 기록", pinned: "고정 정보",
};
export type Widget = keyof typeof widgetNames;
export type HomeLayout = { order: Widget[]; hidden: Widget[] };
const desktop: Widget[] = ["budget", "upcoming", "board", "tasks", "recent", "calendar"];
const mobile: Widget[] = ["budget", "upcoming", "recent", "sticky", "tasks", "log", "pinned"];

export function homeLayout(isMobile: boolean, saved?: HomeLayout): HomeLayout {
  const defaults = isMobile ? mobile : desktop;
  const known = (keys?: Widget[]) => Array.isArray(keys) ? keys.filter((id) => defaults.includes(id)) : [];
  const order = Array.from(new Set([...known(saved?.order), ...defaults]));
  const hidden = Array.from(new Set(known(saved?.hidden)));
  return { order, hidden: hidden.length === order.length ? [] : hidden };
}

export function moveWidget(layout: HomeLayout, id: Widget, offset: 1 | -1): HomeLayout {
  const order = [...layout.order];
  const from = order.indexOf(id);
  const to = from + offset;
  if (from < 0 || to < 0 || to >= order.length) return layout;
  [order[from], order[to]] = [order[to], order[from]];
  return { ...layout, order };
}
