import { useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { Amount, Button, Chip, EmptyState, IconButton } from "@/components/ui";
import {
  SUB_CATEGORY_OPTIONS,
  daysUntilBilling,
  formatBillingRule,
  monthlyTotal,
  subscriptionColor,
  subscriptionInitial,
  useSubscriptions,
} from "@/data/subscriptions";
import { SubHeader } from "@/screens/mobile/shared/SubHeader";
import type { Subscription } from "@/types";
import styles from "./Subscriptions.module.css";

const UPCOMING_DAYS = 7;

export interface SubscriptionsScreenProps {
  onBack: () => void;
  onAdd: () => void;
  /** 구독을 누르면 수정 시트 (상태 변경·삭제 포함) */
  onEdit: (sub: Subscription) => void;
}

const catLabel = (id: string) => SUB_CATEGORY_OPTIONS.find((c) => c.id === id)?.label ?? id;

/** 분류 색 + 머리글자 아바타 — PC 구독 페이지와 같은 표현 */
function SubAvatar({ sub, small }: { sub: Subscription; small?: boolean }) {
  return (
    <span
      className={`${styles.avatar} ${small ? styles.avatarSm : ""}`}
      style={{ background: subscriptionColor(sub) }}
      aria-hidden="true"
    >
      {subscriptionInitial(sub)}
    </span>
  );
}

export const SubscriptionsScreen = ({ onBack, onAdd, onEdit }: SubscriptionsScreenProps) => {
  const { all, status, isLoading } = useSubscriptions();
  const [filter, setFilter] = useState("all");

  const active = useMemo(() => all.filter((s) => s.status === "active"), [all]);
  const total = useMemo(() => monthlyTotal(all), [all]);

  // 분류별 월 구독료 상위 3개
  const topCats = useMemo(() => {
    const byCat = new Map<string, number>();
    for (const s of active) {
      if (s.cycle !== "월") continue;
      byCat.set(s.cat, (byCat.get(s.cat) ?? 0) + s.price);
    }
    return [...byCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  }, [active]);

  // 데이터에 있는 분류만 칩으로 (정규 순서, 목록 밖 분류는 뒤에)
  const chips = useMemo(() => {
    const used = new Set(all.map((s) => s.cat));
    const known = SUB_CATEGORY_OPTIONS.filter((c) => used.has(c.id)).map((c) => c.id);
    const extra = [...used].filter((c) => !known.includes(c));
    return ["all", ...known, ...extra];
  }, [all]);
  const activeFilter = chips.includes(filter) ? filter : "all";

  // 7일 안의 결제 (월·연 결제 모두)
  const upcoming = useMemo(() => {
    const n = new Date();
    const today = new Date(n.getFullYear(), n.getMonth(), n.getDate());
    return active
      .flatMap((s) => {
        const daysAway = daysUntilBilling(s, today);
        return daysAway != null && daysAway <= UPCOMING_DAYS ? [{ s, daysAway }] : [];
      })
      .sort((a, b) => a.daysAway - b.daysAway)
      .slice(0, 3);
  }, [active]);

  const visible = useMemo(() => {
    const list = activeFilter === "all" ? all : all.filter((s) => s.cat === activeFilter);
    return [...list].sort(
      (a, b) =>
        Number(a.status === "paused") - Number(b.status === "paused") ||
        (a.day ?? 0) - (b.day ?? 0),
    );
  }, [all, activeFilter]);

  const addBtn = (
    <IconButton aria-label="구독 추가" variant="ghost" onClick={onAdd}>
      <Icon name="plus" size={20} />
    </IconButton>
  );

  if (status === "error" || all.length === 0) {
    return (
      <div>
        <SubHeader title="구독 관리" onBack={onBack} action={addBtn} />
        {status === "error" ? (
          <EmptyState
            role="alert"
            title="구독을 불러오지 못했어요"
            description="연결을 확인하고 다시 시도해 주세요."
          />
        ) : isLoading ? (
          <p role="status" className={styles.loading}>구독을 불러오는 중이에요…</p>
        ) : (
          <EmptyState
            title="아직 구독이 없어요"
            description="매달 빠져나가는 구독을 추가해 한눈에 관리해 보세요."
            action={
              <Button variant="primary" size="md" onClick={onAdd}>
                <Icon name="plus" size={16} />
                구독 추가
              </Button>
            }
          />
        )}
      </div>
    );
  }

  return (
    <div className={styles.wrap}>
      <SubHeader title="구독 관리" onBack={onBack} action={addBtn} />

      <section className={styles.hero} aria-labelledby="m-subs-total">
        <h2 id="m-subs-total" className={styles.heroLabel}>
          매달 나가는 구독료
        </h2>
        <p className={styles.heroValue}>
          <Amount value={total} size="2xl" />
          <span className={styles.heroSub}>사용 중 {active.length}개</span>
        </p>
        {topCats.length > 0 && (
          <dl className={styles.cats}>
            {topCats.map(([cat, sum]) => (
              <div key={cat}>
                <dt>{catLabel(cat)}</dt>
                <dd>
                  <Amount value={sum} size="sm" />
                </dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      {upcoming.length > 0 && (
        <section aria-labelledby="m-subs-upcoming">
          <h2 id="m-subs-upcoming" className={styles.sectionTitle}>
            다가오는 결제
          </h2>
          <ul className={styles.list}>
            {upcoming.map(({ s, daysAway }) => (
              <li key={s.id}>
                <button type="button" className={styles.row} onClick={() => onEdit(s)}>
                  <SubAvatar sub={s} small />
                  <span className={styles.rowText}>
                    <b>{s.name}</b>
                    <small>
                      {daysAway === 0 ? "오늘" : daysAway === 1 ? "내일" : `${daysAway}일 후`}
                      {" · "}
                      {formatBillingRule(s)}
                    </small>
                  </span>
                  <Amount value={s.price} size="sm" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="m-subs-all">
        <h2 id="m-subs-all" className={styles.sectionTitle}>
          전체 구독
        </h2>
        {chips.length > 2 && (
          <div className={styles.chips} role="group" aria-label="분류">
            {chips.map((id) => (
              <Chip key={id} selected={activeFilter === id} onClick={() => setFilter(id)}>
                {id === "all" ? "전체" : catLabel(id)}
              </Chip>
            ))}
          </div>
        )}
        <ul className={styles.list}>
          {visible.map((s) => {
            const paused = s.status === "paused";
            return (
              <li key={s.id}>
                <button
                  type="button"
                  className={`${styles.row} ${paused ? styles.paused : ""}`}
                  onClick={() => onEdit(s)}
                >
                  <SubAvatar sub={s} />
                  <span className={styles.rowText}>
                    <b>{s.name}</b>
                    <small>
                      {catLabel(s.cat)} · {formatBillingRule(s)}
                    </small>
                  </span>
                  <span className={styles.rowEnd}>
                    <Amount value={s.price} size="sm" />
                    <small>{paused ? "일시정지" : s.cycle === "년" ? "1년" : "한 달"}</small>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
};
