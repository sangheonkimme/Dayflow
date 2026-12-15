import { useEffect, useState } from "react";

/**
 * 가상 키보드가 가린 화면 아래쪽 높이(px).
 *
 * 루트 viewport 의 `interactive-widget=resizes-content` 덕분에 Android Chrome 은
 * 키보드가 뜨면 레이아웃 뷰포트(=100dvh)가 줄어 0 이 나온다. iOS Safari 는 이 설정을
 * 무시하고 레이아웃 뷰포트를 그대로 두므로, visualViewport 로 가려진 높이를 구해
 * 바텀시트를 그만큼 올린다(저장 버튼이 키보드 밑에 숨지 않게).
 */
export function useKeyboardInset(active: boolean): number {
  const [inset, setInset] = useState(0);

  useEffect(() => {
    const vv = typeof window === "undefined" ? null : window.visualViewport;
    if (!active || !vv) {
      setInset(0);
      return undefined;
    }
    const update = () => {
      const hidden = window.innerHeight - (vv.height + vv.offsetTop);
      // 주소창 수축 같은 1~2px 흔들림은 무시한다.
      setInset(hidden > 40 ? Math.round(hidden) : 0);
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, [active]);

  return inset;
}
