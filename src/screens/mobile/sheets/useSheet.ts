import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";

/**
 * 모바일 바텀시트 공용 동작 훅.
 * 전 시트가 동일한 래퍼 구조(scrim + .dfmSheet + grip + head + body)를
 * 공유하므로, 열림/닫힘 부수동작을 한 곳에서 처리한다.
 *
 * - ESC 키로 닫기 (기존 useEscapeKey 흡수)
 * - grip/head 드래그로 스냅 전환 (medium ↔ large) — snaps 지정 시
 * - 최소 스냅에서 임계 초과로 끌어내리면 닫기 (swipe-down)
 *
 * DOM 접근이 필요한 focus trap / 드래그는 sheetRef 로 공유한다.
 */

type Snap = "medium" | "large";

interface UseSheetOptions {
  open: boolean;
  onClose: () => void;
  /** medium/large 리사이즈 스냅. 생략 시 고정 높이(드래그는 닫기 용도만). */
  snaps?: Snap[];
}

// medium 스냅 높이 (.dfm 프레임 대비 %). large 는 CSS max-height(88%) 그대로.
const MEDIUM_HEIGHT = "60%";
// large → medium 로 내려앉는 드래그 임계.
const SNAP_DOWN_PX = 70;
// medium → large 로 되돌리는 위로-드래그 임계.
const SNAP_UP_PX = 40;
// 최소 스냅에서 이만큼 끌어내리면 닫기.
const CLOSE_DRAG_PX = 110;
// 짧게 끌어도 이 속도(px/ms)를 넘기면 플릭으로 간주해 닫기.
const CLOSE_VELOCITY = 0.6;

export function useSheet({ open, onClose, snaps }: UseSheetOptions) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const hasSnaps = !!snaps && snaps.length > 1;

  // onClose 는 호출부에서 인라인 화살표(() => onClose?.())로 넘어와 매 렌더
  // identity 가 바뀐다. effect/핸들러가 이를 직접 참조하면 드래그 중 pointermove
  // 마다 리스너를 재구독하게 되므로, latest-ref 로 안정화한다.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [snap, setSnap] = useState<Snap>("large");
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);

  // 드래그 추적용 (리렌더 유발 없이 최신값 유지).
  const draggingRef = useRef(false);
  const startY = useRef(0);
  const startT = useRef(0);
  const rawDy = useRef(0);

  // 재오픈 시 스냅/드래그 초기화.
  useEffect(() => {
    if (open) {
      setSnap("large");
      setDragY(0);
    }
  }, [open]);

  // 닫힌 동안 시트와 스크림을 inert 로 만든다. MobileApp 은 열린 시트만 마운트하지만
  // (useSheetPresence), 진입 직전·퇴장 애니메이션 동안에도 Tab 포커스가 화면 밖
  // 시트로 들어가 .dfm 을 스크롤시키지 않도록 이중으로 막는다.
  // focus trap effect 보다 먼저 선언해야 열릴 때 inert 해제 → focus 순서가 맞다.
  useEffect(() => {
    const el = sheetRef.current;
    if (!el) return;
    const scrim = el.previousElementSibling as HTMLElement | null;
    const targets = scrim ? [el, scrim] : [el];
    targets.forEach((node) => {
      if (open) node.removeAttribute("inert");
      else node.setAttribute("inert", "");
    });
  }, [open]);

  // ESC 닫기. onClose 는 ref 로 참조 → open 변화에만 재구독(드래그 중 churn 없음).
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // focus trap: 열릴 때 시트 컨테이너로 포커스(인풋 대신 → 키보드 즉시 팝업
  // 방지, 스크린리더는 dialog 라벨 낭독), Tab 이 시트 밖으로 못 나가게 순환,
  // 닫힐 때 트리거 요소로 포커스 반환.
  useEffect(() => {
    if (!open) return undefined;
    const el = sheetRef.current;
    const prevFocus = document.activeElement as HTMLElement | null;
    el?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !el) return;
      const nodes = el.querySelectorAll<HTMLElement>(
        'a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])',
      );
      if (nodes.length === 0) {
        e.preventDefault();
        return;
      }
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const active = document.activeElement;
      if (e.shiftKey) {
        if (active === first || active === el) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    el?.addEventListener("keydown", onKey);
    return () => {
      el?.removeEventListener("keydown", onKey);
      prevFocus?.focus?.({ preventScroll: true });
    };
  }, [open]);

  // 배경 격리: 열릴 때 시트의 형제 요소(자신/스크림 제외)에 inert 부여 →
  // 스크린리더/키보드 포커스가 배경 콘텐츠로 새지 않는다. 스크림은 백드롭
  // 탭 닫기를 살려야 하므로 제외. 각 시트 컴포넌트가 <scrim><sheet> 순으로
  // 렌더하므로 스크림 = 시트의 직전 형제. 닫힐 때 내가 건 것만 해제.
  useEffect(() => {
    if (!open) return undefined;
    const el = sheetRef.current;
    const parent = el?.parentElement;
    if (!el || !parent) return undefined;
    const scrim = el.previousElementSibling;
    const inerted: HTMLElement[] = [];
    Array.from(parent.children).forEach((child) => {
      if (child === el || child === scrim) return;
      const node = child as HTMLElement;
      if (!node.hasAttribute("inert")) {
        node.setAttribute("inert", "");
        inerted.push(node);
      }
    });
    return () => {
      inerted.forEach((node) => node.removeAttribute("inert"));
    };
  }, [open]);

  // 핸들러는 gripHandlers 객체로 DOM 에 직접 spread 되어 매 렌더 재부착되므로
  // useCallback 이점이 없다 → 평범한 함수로 유지(불필요한 memo 제거).
  const onPointerDown = (e: ReactPointerEvent) => {
    // 헤더 내부의 컨트롤(닫기 버튼 등) 조작은 드래그로 가로채지 않는다.
    if ((e.target as HTMLElement).closest("button,a,input,textarea,select")) {
      return;
    }
    draggingRef.current = true;
    startY.current = e.clientY;
    startT.current = performance.now();
    rawDy.current = 0;
    setDragging(true);
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    if (!draggingRef.current) return;
    rawDy.current = e.clientY - startY.current;
    // 아래로 끄는 것만 시각 반영 (위로는 스냅 판정에만 사용).
    setDragY(Math.max(0, rawDy.current));
  };

  const endDrag = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setDragging(false);
    const dy = rawDy.current;
    const dt = performance.now() - startT.current;
    const velocity = dy / Math.max(1, dt);
    setDragY(0);
    // 최소 스냅(스냅 없는 시트 or medium)에서 임계 이상 끌어내리거나
    // 빠르게 플릭하면 닫는다.
    const atSmallest = !hasSnaps || snap === "medium";
    if (
      atSmallest &&
      dy > 0 &&
      (dy > CLOSE_DRAG_PX || velocity > CLOSE_VELOCITY)
    ) {
      onCloseRef.current();
      return;
    }
    if (!hasSnaps) return;
    // large 에서 충분히 내리면 medium, medium 에서 충분히 올리면 large.
    if (snap === "large" && dy > SNAP_DOWN_PX) setSnap("medium");
    else if (snap === "medium" && dy < -SNAP_UP_PX) setSnap("large");
  };

  const sheetStyle: CSSProperties = {
    ...(hasSnaps && snap === "medium" ? { height: MEDIUM_HEIGHT } : {}),
    ...(dragging
      ? { transform: `translateY(${dragY}px)`, transition: "none" }
      : {}),
  };

  const gripHandlers = {
    onPointerDown,
    onPointerMove,
    onPointerUp: endDrag,
    onPointerCancel: endDrag,
  };

  return { sheetRef, gripHandlers, sheetStyle, snap };
}

// 시트 퇴장 트랜지션(.dfmSheet transform 0.28s)보다 조금 길게.
const EXIT_MS = 320;

/**
 * 시트 마운트 수명 관리. 닫힌 시트를 DOM 에 두지 않는다.
 * - open 이 true 가 되면 먼저 닫힌 상태(shown=false)로 마운트하고, 다음 프레임에
 *   shown=true 로 바꿔 진입 트랜지션을 살린다.
 * - open 이 false 가 되면 shown=false 로 퇴장 트랜지션을 돌린 뒤 EXIT_MS 후 언마운트.
 * 시트 컴포넌트에는 open={shown} 을 넘긴다.
 */
export function useSheetPresence(open: boolean, exitMs = EXIT_MS) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setShown(true));
      });
      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      };
    }
    setShown(false);
    const t = window.setTimeout(() => setMounted(false), exitMs);
    return () => window.clearTimeout(t);
  }, [open, exitMs]);

  return { mounted, shown };
}
