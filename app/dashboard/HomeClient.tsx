"use client";

import { useRouter } from "next/navigation";
import { HomePage } from "@/screens/home/HomePage";
import { usePreferences } from "@/data/preferences";
import { useModalStore } from "@/store/modal";
import { useSearchStore } from "@/store/search";
import { navKeyToHref } from "@/lib/nav";

export default function DashboardHome() {
  const router = useRouter();
  const [tweaks, setTweak] = usePreferences();
  const openTxn = useModalStore((s) => s.openTxn);
  const openEvent = useModalStore((s) => s.openEvent);
  const setSearchOpen = useSearchStore((s) => s.setOpen);

  return (
    <HomePage
      tweaks={tweaks}
      setTweak={setTweak}
      onQuickEntry={(text) => openTxn(undefined, text)}
      onSearch={() => setSearchOpen(true)}
      onAddTxn={() => openTxn()}
      onEditTxn={(txn) => openTxn(txn)}
      onEditEvent={openEvent}
      onOpenCalendar={() => router.push(navKeyToHref("calendar"))}
    />
  );
}
