import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { IMAGE_TOOLS_PUBLIC } from "@/lib/feature-flags";
import { useAuth } from "@/data/auth";
import { useUserPlan } from "@/data/plan/useUserPlan";
import { useSubscriptions, monthlyTotal } from "@/data/subscriptions";
import { formatWon } from "@/lib/format";
import { usePreferences } from "@/data/preferences";
import { isSupabaseConfigured } from "@/lib/supabase";
import { useDataModeStore } from "@/store/dataMode";
import type { Tweaks } from "@/types";

type PaydayType = NonNullable<Tweaks["paydayType"]>;
import styles from "./Menu.module.css";

type MenuRoute = "subs" | "theme" | "salary" | "loan";

export interface MobileMenuProps {
  onNavigate: (route: MenuRoute) => void;
  onProfile: () => void;
}

/** 프로필 버튼으로 여는 메뉴 — 구독·알림·프로필·테마·도구. */
export const MobileMenu = ({ onNavigate, onProfile }: MobileMenuProps) => {
  const { user } = useAuth();
  const [prefs, setTweak] = usePreferences();
  const { isPro, isLoading: planLoading, isError: planError } = useUserPlan();
  const mode = useDataModeStore((s) => s.mode);
  const { all: subs } = useSubscriptions();
  const name = user?.displayName || user?.email?.split("@")[0] || "나";
  const email = user?.email ?? "게스트";
  const showPlan = !!user && mode === "live" && isSupabaseConfigured && !planLoading && !planError;
  const avatarChar = (name[0] ?? "나").toUpperCase();
  const activeSubs = subs.filter((s) => s.status === "active").length;
  const subsSub = activeSubs
    ? `${activeSubs}개 사용 중 · 매달 ${formatWon(monthlyTotal(subs))}`
    : "구독을 추가해 보세요";

  const settings: { icon: string; title: string; sub: string; route: MenuRoute }[] = [
    { icon: "repeat", title: "구독 관리", sub: subsSub, route: "subs" },
    { icon: "moon", title: "테마 · 모양", sub: "다크 모드 · 포인트 컬러", route: "theme" },
  ];

  return (
    <div className={styles.wrap}>
      <button type="button" className={styles.profile} onClick={onProfile}>
        <span className={styles.avatar} aria-hidden="true">
          {avatarChar}
        </span>
        <span className={styles.text}>
          <span className={styles.title}>{name}</span>
          <span className={styles.sub}>
            {showPlan ? `${email} · ${isPro ? "Pro" : "무료 플랜"}` : email}
          </span>
        </span>
        <Icon name="chevronRight" size={18} />
      </button>

      <section aria-labelledby="m-menu-settings">
        <h2 id="m-menu-settings" className={styles.groupTitle}>
          설정
        </h2>
        <ul className={styles.group}>
          {settings.map((it) => (
            <li key={it.route}>
              <button
                type="button"
                className={styles.row}
                onClick={() => onNavigate(it.route)}
              >
                <RowBody icon={it.icon} title={it.title} sub={it.sub} />
                <Icon name="chevronRight" size={16} />
              </button>
            </li>
          ))}
          <li className={`${styles.row} ${styles.rowStatic}`}>
            <RowBody icon="bell" title="구독 결제 알림" sub="결제 3일 전부터 당일까지 홈에 표시" />
            <input type="checkbox" role="switch" aria-label="정기 구독 결제 알림"
              checked={!!prefs.billingReminders}
              onChange={(e) => setTweak("billingReminders", e.target.checked)} />
          </li>
          <PaydayRow />
        </ul>
      </section>

      <section aria-labelledby="m-menu-tools">
        <h2 id="m-menu-tools" className={styles.groupTitle}>
          도구
        </h2>
        <ul className={styles.group}>
          {IMAGE_TOOLS_PUBLIC && (
            <>
              <li>
                <Link href="/tools/crop" className={styles.row}>
                  <RowBody
                    icon="crop"
                    title="이미지 자르기"
                    sub="빠른 크롭과 내보내기"
                  />
                  <Icon name="chevronRight" size={16} />
                </Link>
              </li>
              <li>
                <Link href="/tools/pdf" className={styles.row}>
                  <RowBody
                    icon="pdf"
                    title="이미지 → PDF"
                    sub="여러 이미지를 한 파일로"
                  />
                  <Icon name="chevronRight" size={16} />
                </Link>
              </li>
            </>
          )}
          <li>
            <button
              type="button"
              className={styles.row}
              onClick={() => onNavigate("salary")}
            >
              <RowBody icon="coin" title="연봉 계산기" sub="실수령액 · 4대 보험" />
              <Icon name="chevronRight" size={16} />
            </button>
          </li>
          <li>
            <button
              type="button"
              className={styles.row}
              onClick={() => onNavigate("loan")}
            >
              <RowBody
                icon="calculator"
                title="대출 이자 계산기"
                sub="월 상환액 · 총 이자"
              />
              <Icon name="chevronRight" size={16} />
            </button>
          </li>
        </ul>
      </section>
    </div>
  );
};

// 월급일 — 홈의 남은 예산(D-day · 하루 사용 가능 금액)이 이 날짜로 계산된다.
// PC 환경설정(가계부 설정)과 같은 값을 쓴다.
const PAYDAY_DAYS = Array.from({ length: 30 }, (_, i) => i + 2); // 2~31일

const PaydayRow = () => {
  const [tweaks, setTweak] = usePreferences();
  const value =
    tweaks.paydayType === "fixed"
      ? `d:${tweaks.payday ?? 25}`
      : (tweaks.paydayType ?? "");
  const onChange = (next: string) => {
    if (next.startsWith("d:")) {
      setTweak("paydayType", "fixed");
      setTweak("payday", Number(next.slice(2)));
    } else {
      setTweak("paydayType", next === "" ? undefined : (next as PaydayType));
    }
  };
  return (
    <li className={`${styles.row} ${styles.rowStatic}`}>
      <RowBody icon="wallet" title="월급일" sub="홈의 남은 예산을 이 날짜로 계산해요" />
      <select
        className={styles.select}
        aria-label="월급일"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">기록으로 추정</option>
        <option value="firstDay">매월 1일</option>
        {PAYDAY_DAYS.map((d) => (
          <option key={d} value={`d:${d}`}>
            매월 {d}일
          </option>
        ))}
        <option value="lastDay">매월 말일</option>
      </select>
    </li>
  );
};

const RowBody = ({
  icon,
  title,
  sub,
}: {
  icon: string;
  title: ReactNode;
  sub: ReactNode;
}) => (
  <>
    <span className={styles.ico} aria-hidden="true">
      <Icon name={icon} size={18} />
    </span>
    <span className={styles.text}>
      <span className={styles.title}>{title}</span>
      <span className={styles.sub}>{sub}</span>
    </span>
  </>
);
