"use client";

import { useCallback, useState, type ReactNode } from "react";
import type { CalendarEvent, StickyNote, Subscription, Txn, TxnType } from "@/types";
import { AddEventSheet } from "./AddEventSheet";
import { AddSubSheet } from "./AddSubSheet";
import { AddTxnSheet } from "./AddTxnSheet";
import { ChangePasswordSheet } from "./ChangePasswordSheet";
import { EditProfileSheet } from "./EditProfileSheet";
import { SearchSheet, type SearchPick } from "./SearchSheet";
import { StickySheet } from "./StickySheet";
import { TxnDetailSheet } from "./TxnDetailSheet";
import { UpgradeSheet } from "./UpgradeSheet";
import { useSheetPresence } from "./useSheet";

function useTargetedSheet<T>(value: T) {
  const [state, setState] = useState({ open: false, value, sequence: 0 });
  // 퇴장 중에는 내용을 유지하고, 다시 열면 새 폼으로 마운트한다.
  const show = useCallback(
    (value: T) => setState((prev) => ({ open: true, value, sequence: prev.sequence + 1 })),
    [],
  );
  const hide = useCallback(() => setState((prev) => ({ ...prev, open: false })), []);
  return { ...state, show, hide };
}

function useSheetVisibility() {
  const [open, setOpen] = useState(false);
  return {
    open,
    show: () => setOpen(true),
    hide: () => setOpen(false),
  };
}

export function useMobileSheets() {
  const addTxn = useTargetedSheet<TxnType>("out");
  const txnDetail = useTargetedSheet<Txn | null>(null);
  const event = useTargetedSheet<{ editing?: CalendarEvent; date?: string }>({});
  const subscription = useTargetedSheet<Subscription | undefined>(undefined);
  const sticky = useTargetedSheet<StickyNote | undefined>(undefined);
  const search = useSheetVisibility();
  const upgrade = useSheetVisibility();
  const editProfile = useSheetVisibility();
  const password = useSheetVisibility();

  return {
    addTxn,
    txnDetail,
    event,
    subscription,
    sticky,
    search,
    upgrade,
    editProfile,
    password,
    openEvent: (editing?: CalendarEvent, date?: string) => event.show({ editing, date }),
  };
}

/** 진입·퇴장 애니메이션 동안만 시트 DOM을 유지한다. */
function SheetSlot({
  open,
  children,
}: {
  open: boolean;
  children: (shown: boolean) => ReactNode;
}) {
  const { mounted, shown } = useSheetPresence(open);
  return mounted ? <>{children(shown)}</> : null;
}

interface MobileSheetsProps {
  sheets: ReturnType<typeof useMobileSheets>;
  onSearchPick: (pick: SearchPick) => void;
  onSavedEventDate: (date: string) => void;
}

export function MobileSheets({ sheets, onSearchPick, onSavedEventDate }: MobileSheetsProps) {
  const { txnDetail, addTxn, event, subscription, sticky, search, upgrade, editProfile, password } = sheets;

  return (
    <>
      <SheetSlot open={txnDetail.open}>
        {(shown) =>
          txnDetail.value && (
            <TxnDetailSheet
              key={txnDetail.sequence}
              open={shown}
              txn={txnDetail.value}
              onClose={txnDetail.hide}
            />
          )
        }
      </SheetSlot>
      <SheetSlot open={addTxn.open}>
        {(shown) => (
          <AddTxnSheet
            key={addTxn.sequence}
            open={shown}
            initialType={addTxn.value}
            onClose={addTxn.hide}
          />
        )}
      </SheetSlot>
      <SheetSlot open={event.open}>
        {(shown) => (
          <AddEventSheet
            key={event.sequence}
            open={shown}
            editing={event.value.editing}
            initialDate={event.value.date}
            onClose={event.hide}
            onSavedDate={onSavedEventDate}
          />
        )}
      </SheetSlot>
      <SheetSlot open={subscription.open}>
        {(shown) => (
          <AddSubSheet
            key={subscription.sequence}
            open={shown}
            editing={subscription.value}
            onClose={subscription.hide}
          />
        )}
      </SheetSlot>
      <SheetSlot open={sticky.open}>
        {(shown) => (
          <StickySheet
            key={sticky.sequence}
            open={shown}
            editing={sticky.value}
            onClose={sticky.hide}
          />
        )}
      </SheetSlot>
      <SheetSlot open={search.open}>
        {(shown) => <SearchSheet open={shown} onClose={search.hide} onPick={onSearchPick} />}
      </SheetSlot>
      <SheetSlot open={upgrade.open}>
        {(shown) => <UpgradeSheet open={shown} onClose={upgrade.hide} />}
      </SheetSlot>
      <SheetSlot open={editProfile.open}>
        {(shown) => <EditProfileSheet open={shown} onClose={editProfile.hide} />}
      </SheetSlot>
      <SheetSlot open={password.open}>
        {(shown) => <ChangePasswordSheet open={shown} onClose={password.hide} />}
      </SheetSlot>
    </>
  );
}
