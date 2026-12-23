import { useMemo } from "react";
import { usePreferences } from "@/data/preferences";
import { useSubscriptions } from "@/data/subscriptions";
import { useToday } from "@/hooks/useToday";
import { billingReminders } from "@/lib/subscription-billing";
import { formatAmount } from "@/lib/format";
import { Badge, Card } from "@/components/ui";
import styles from "./BillingReminders.module.css";

export function BillingReminders() {
  const [prefs] = usePreferences();
  const { all } = useSubscriptions();
  const today = useToday();
  const bills = useMemo(() => prefs.billingReminders ? billingReminders(all, today) : [], [prefs.billingReminders, all, today]);
  if (!bills.length) return null;
  return (
    <Card as="section" padding="sm" heading="구독 결제 알림">
      <ul className={styles.bills}>
        {bills.map(({ sub, days }) => (
          <li key={sub.id}>
            <Badge tone="highlight">{days === 0 ? "오늘" : days === 1 ? "내일" : `${days}일 후`}</Badge>
            <span>{sub.name}</span>
            <strong>{formatAmount(sub.price)}</strong>
          </li>
        ))}
      </ul>
    </Card>
  );
}
