import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type TouchEvent as ReactTouchEvent,
} from "react";
import { Icon } from "@/components/Icon";
import styles from "@/screens/mobile/mobile.module.css";

export type SwipeActionColor =
  | "delete"
  | "edit"
  | "neutral"
  | "yellow"
  | "pink"
  | "blue"
  | "mint"
  | "red";

export interface SwipeAction {
  label: string;
  color?: SwipeActionColor;
  /** Icon 이름 */
  icon?: string;
  onClick: () => void;
}

export interface SwipeRowProps {
  children: ReactNode;
  /** 동작 하나(삭제)만 둘 때 */
  onDelete?: () => void;
  /** 여러 동작. 마지막 동작이 끝까지 밀었을 때 실행된다. */
  actions?: SwipeAction[];
  actionLabel?: string;
  revealWidth?: number;
}

const ACT_CLASS: Record<SwipeActionColor, string | undefined> = {
  delete: styles.actDelete,
  edit: styles.actEdit,
  neutral: styles.actNeutral,
  yellow: styles.actYellow,
  pink: styles.actPink,
  blue: styles.actBlue,
  mint: styles.actMint,
  red: styles.actRed,
};

export const SwipeRow = ({
  children,
  onDelete,
  actions,
  actionLabel = "삭제",
  revealWidth,
}: SwipeRowProps) => {
  const acts: SwipeAction[] =
    actions && actions.length
      ? actions
      : onDelete
        ? [
            {
              label: actionLabel,
              color: "delete" as const,
              onClick: onDelete,
              icon: "trash",
            },
          ]
        : [];
  const perWidth = 76;
  const totalWidth = revealWidth ?? perWidth * acts.length;

  const [dx, setRenderedDx] = useState(0);
  const [open, setOpen] = useState(false);
  const [animating, setAnimating] = useState(false);
  const [removing, setRemoving] = useState(false);
  const startX = useRef(0);
  const startDx = useRef(0);
  const latestDx = useRef(0);
  const dragging = useRef(false);
  const moved = useRef(false);
  const stopMouseTracking = useRef<(() => void) | null>(null);

  useEffect(() => () => stopMouseTracking.current?.(), []);

  const setDx = (next: number) => {
    latestDx.current = next;
    setRenderedDx(next);
  };

  const onStart = (clientX: number) => {
    startX.current = clientX;
    startDx.current = latestDx.current;
    dragging.current = true;
    moved.current = false;
    setAnimating(false);
  };
  const onMove = (clientX: number) => {
    if (!dragging.current) return;
    const delta = clientX - startX.current;
    if (Math.abs(delta) > 4) moved.current = true;
    let next = startDx.current + delta;
    // only allow swipe-left (negative); rubber band on right
    if (next > 0) next = next * 0.25;
    // sticky stop at the reveal width — needs extra pull to go further into full-swipe territory
    if (acts.length && next < -totalWidth) {
      const over = -next - totalWidth;
      next = -totalWidth - over * 0.45;
    }
    if (next < -totalWidth * 1.8)
      next = -totalWidth * 1.8 + (next + totalWidth * 1.8) * 0.2;
    setDx(next);
  };
  const onEnd = () => {
    if (!dragging.current) return;
    dragging.current = false;
    if (!acts.length) {
      setAnimating(true);
      setDx(0);
      return;
    }
    setAnimating(true);
    // far-swipe → fire last action (usually delete)
    if (latestDx.current < -totalWidth * 1.8) {
      const last = acts[acts.length - 1];
      if (last.color === "delete") {
        setRemoving(true);
        setDx(-600);
        setTimeout(() => last.onClick?.(), 220);
      } else {
        setDx(0);
        setOpen(false);
        last.onClick?.();
      }
      return;
    }
    // sticky reveal: open as soon as user pulls past ~25% of reveal width, snap to fully open
    if (latestDx.current < -totalWidth * 0.25) {
      setDx(-totalWidth);
      setOpen(true);
    } else {
      setDx(0);
      setOpen(false);
    }
  };

  const cancelDrag = () => {
    if (!dragging.current) return;
    dragging.current = false;
    moved.current = false;
    setAnimating(true);
    setDx(open ? -totalWidth : 0);
  };

  // touch handlers
  const onTouchStart = (e: ReactTouchEvent) => onStart(e.touches[0].clientX);
  const onTouchMove = (e: ReactTouchEvent) => onMove(e.touches[0].clientX);
  const onTouchEnd = () => onEnd();
  // mouse handlers (for desktop preview)
  const onMouseDown = (e: ReactMouseEvent) => {
    if (e.button !== 0) return;
    stopMouseTracking.current?.();
    onStart(e.clientX);
    const move = (ev: MouseEvent) => onMove(ev.clientX);
    const stop = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      window.removeEventListener("blur", cancel);
      stopMouseTracking.current = null;
    };
    const up = () => {
      stop();
      onEnd();
    };
    const cancel = () => {
      stop();
      cancelDrag();
    };
    stopMouseTracking.current = stop;
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    window.addEventListener("blur", cancel);
  };

  // suppress click if we actually swiped
  const onClickCapture = (e: ReactMouseEvent) => {
    if (moved.current || open) {
      e.stopPropagation();
      e.preventDefault();
      moved.current = false;
      // tap outside on open row → close
      if (open) {
        setAnimating(true);
        setDx(0);
        setOpen(false);
      }
    }
  };

  const handleAction = (e: ReactMouseEvent, a: SwipeAction) => {
    e.stopPropagation();
    if (a.color === "delete") {
      setAnimating(true);
      setRemoving(true);
      setDx(-600);
      setTimeout(() => a.onClick?.(), 220);
    } else {
      setAnimating(true);
      setDx(0);
      setOpen(false);
      a.onClick?.();
    }
  };

  return (
    <div className={styles.dfmSwipe + (removing ? " " + styles.removing : "")}>
      {acts.length > 0 && (
        <div className={styles.dfmSwipeActions} style={{ width: totalWidth }}>
          {acts.map((a, i) => {
            const colorKey = a.color || "neutral";
            const colorCls = ACT_CLASS[colorKey] ?? styles.actNeutral;
            return (
              <button
                key={i}
                type="button"
                className={`${styles.dfmSwipeAction} ${colorCls}`}
                onClick={(e) => handleAction(e, a)}
              >
                {a.icon && <Icon name={a.icon} size={16} />}
                <span>{a.label}</span>
              </button>
            );
          })}
        </div>
      )}
      <div
        role="presentation"
        className={styles.dfmSwipeContent + (animating ? " " + styles.anim : "")}
        style={{ transform: `translateX(${dx}px)` }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={cancelDrag}
        onMouseDown={onMouseDown}
        onClickCapture={onClickCapture}
      >
        {children}
      </div>
    </div>
  );
};

