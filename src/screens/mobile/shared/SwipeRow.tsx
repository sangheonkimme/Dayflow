import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type TouchEvent as ReactTouchEvent,
} from "react";
import { Icon } from "@/components/Icon";
import { DELETE_FAILED } from "@/hooks/useFormAction";
import styles from "@/screens/mobile/mobile.module.css";
import { showToast } from "@/screens/mobile/shared/Toast";

export type SwipeActionColor =
  | "delete"
  | "edit"
  | "neutral"
  | "yellow"
  | "pink"
  | "blue"
  | "mint"
  | "red";

export type SwipeAction = {
  label: string;
  /** Icon 이름 */
  icon?: string;
} & (
  | { color: "delete"; onClick: () => Promise<void> }
  | { color?: Exclude<SwipeActionColor, "delete">; onClick: () => void }
);

export interface SwipeRowProps {
  children: ReactNode;
  /** 동작 하나(삭제)만 둘 때 */
  onDelete?: () => Promise<void>;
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
              color: "delete",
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
  const deletePending = useRef(false);
  const mounted = useRef(true);
  const stopMouseTracking = useRef<(() => void) | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      stopMouseTracking.current?.();
    };
  }, []);

  const setDx = (next: number) => {
    latestDx.current = next;
    setRenderedDx(next);
  };

  const runAction = (action: SwipeAction) => {
    if (deletePending.current) return;
    setAnimating(true);
    setOpen(false);
    if (action.color !== "delete") {
      setDx(0);
      action.onClick();
      return;
    }

    deletePending.current = true;
    setRemoving(true);
    setDx(-600);
    window.setTimeout(async () => {
      try {
        await action.onClick();
      } catch {
        deletePending.current = false;
        if (mounted.current) {
          moved.current = false;
          setRemoving(false);
          setDx(0);
        }
        showToast(DELETE_FAILED, "error");
      }
    }, 220);
  };

  const onStart = (clientX: number) => {
    if (deletePending.current) return;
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
    // far-swipe → fire last action (usually delete)
    if (latestDx.current < -totalWidth * 1.8) {
      runAction(acts[acts.length - 1]);
      return;
    }
    setAnimating(true);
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
    if (deletePending.current || moved.current || open) {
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

  return (
    <div className={styles.dfmSwipe + (removing ? " " + styles.removing : "")} inert={removing}>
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
                onClick={(e) => {
                  e.stopPropagation();
                  runAction(a);
                }}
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

