"use client";

import { useMemo } from "react";
import { Topbar } from "@/components/Shell";
import { useTransactions } from "@/data/transactions";
import { useSubscriptions } from "@/data/subscriptions";
import { preferredPayday } from "@/lib/payday";
import type { SetPreference } from "@/data/preferences";
import type { EventDraft, Tweaks, Txn } from "@/types";
import { BudgetHero, budgetHeadline, computeHomeBudget } from "./BudgetHero";
import { Upcoming } from "./Upcoming";
import { RecentTxns } from "./RecentTxns";
import { Checklist } from "./Checklist";
import { StickyNotes, DailyLogCard, PinnedInfoCard } from "./StickyNotes";
import { MiniCalendar } from "./MiniCalendar";
import { FocusTimer } from "./FocusTimer";
import styles from "./HomePage.module.css";

// docs/redesign-2026-12.md §5.2 — 홈. 위에서부터
// 상단 줄(Topbar) → 1행 BudgetHero + Upcoming → 2행 (RecentTxns · 스티커) + 오늘 할 일 → 3행 "책상".

export interface HomePageProps {
  tweaks: Tweaks;
  setTweak: SetPreference;
  /** 상단 빠른 기록에서 Enter → 빠른 기록 모달에 text 전달 */
  onQuickEntry: (text: string) => void;
  onSearch: () => void;
  /** 거래 추가 모달 */
  onAddTxn: () => void;
  onEditTxn: (txn: Txn) => void;
  /** 일정 모달 (draft 가 없으면 새 일정) */
  onEditEvent: (draft?: EventDraft) => void;
  /** 캘린더 화면으로 이동 */
  onOpenCalendar: () => void;
}

export function HomePage({
  tweaks,
  setTweak,
  onQuickEntry,
  onSearch,
  onAddTxn,
  onEditTxn,
  onEditEvent,
  onOpenCalendar,
}: HomePageProps) {
  const { all: txns } = useTransactions();
  const { all: subs } = useSubscriptions();
  const paydaySetting = preferredPayday(tweaks);
  const budget = useMemo(
    () => computeHomeBudget(txns, subs, new Date(), paydaySetting),
    [txns, subs, paydaySetting],
  );

  return (
    <>
      <Topbar
        headline={budgetHeadline(budget)}
        onQuickEntry={onQuickEntry}
        onSearch={onSearch}
        dark={tweaks.dark}
        onToggleDark={() => setTweak("dark", !tweaks.dark)}
        timerSlot={<FocusTimer />}
      />

      <div className={styles.page}>
        <div className={`${styles.row} ${styles.rowStretch}`}>
          <BudgetHero budget={budget} onAdd={onAddTxn} />
          <Upcoming
            nextPayday={budget.paydayKnown ? budget.nextPayday : null}
            payAmount={budget.lastPayAmount}
            onEditEvent={onEditEvent}
          />
        </div>

        {/* 스티커는 넓은 왼쪽 열에서 3장이 한 줄로 놓여 높이가 가장 낮다 → 최근 거래 아래에 둔다 */}
        <div className={styles.row}>
          <div className={styles.side}>
            <RecentTxns onEditTxn={onEditTxn} onAdd={onAddTxn} />
            <StickyNotes />
          </div>
          <Checklist />
        </div>

        <div className={styles.desk}>
          <DailyLogCard />
          <PinnedInfoCard />
          {tweaks.showCalendar && (
            <MiniCalendar onOpen={onOpenCalendar} onEditEvent={onEditEvent} />
          )}
        </div>
      </div>
    </>
  );
}
