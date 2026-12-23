"use client";

import { BillingReminders } from "@/components/BillingReminders";
import { useToday } from "@/hooks/useToday";
import { useMemo } from "react";
import { Topbar } from "@/components/Shell";
import { useTransactions } from "@/data/transactions";
import { useSubscriptions } from "@/data/subscriptions";
import { preferredPayday } from "@/lib/payday";
import type { SetPreference } from "@/data/preferences";
import type { EventDraft, Tweaks, Txn } from "@/types";
import { computeHomeBudget } from "@/lib/home-budget";
import { BudgetHero, budgetHeadline } from "./BudgetHero";
import { Upcoming } from "./Upcoming";
import { RecentTxns } from "./RecentTxns";
import { Checklist } from "./Checklist";
import { DeskBoard } from "./StickyNotes";
import { MiniCalendar } from "./MiniCalendar";
import { FocusTimer } from "./FocusTimer";
import styles from "./HomePage.module.css";

// 홈 카드 배치는 docs/redesign-2026-12.md §5.2 참고.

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
  const today = useToday();
  const budget = useMemo(
    () => computeHomeBudget(txns, subs, today, paydaySetting),
    [txns, subs, today, paydaySetting],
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
        <BillingReminders />
        <div className={`${styles.row} ${styles.rowStretch}`}>
          <BudgetHero budget={budget} onAdd={onAddTxn} />
          <Upcoming
            nextPayday={budget.paydayKnown ? budget.nextPayday : null}
            payAmount={budget.lastPayAmount}
            reserved={budget.reserved}
            onEditEvent={onEditEvent}
          />
        </div>

        <div className={styles.row}>
          <div className={styles.side}>
            <DeskBoard />
            <RecentTxns onEditTxn={onEditTxn} onAdd={onAddTxn} />
          </div>
          <div className={styles.side}>
            <Checklist />
            {tweaks.showCalendar && (
              <MiniCalendar onOpen={onOpenCalendar} onEditEvent={onEditEvent} />
            )}
          </div>
        </div>
      </div>
    </>
  );
}
