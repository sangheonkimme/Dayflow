import { useCallback, useSyncExternalStore } from "react";

/**
 * CSS 미디어 쿼리 일치 여부.
 *
 * 서버와 hydration 첫 렌더에서는 항상 false 를 돌려주고, hydration 이 끝난 뒤
 * 실제 값으로 다시 그린다. 첫 렌더에서 window 를 읽으면 서버 HTML(false)과
 * 달라져 좁은 화면에서 hydration 오류가 난다.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (notify: () => void) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", notify);
      return () => mql.removeEventListener("change", notify);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}
