import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { IMAGE_TOOLS_PUBLIC } from "@/lib/feature-flags";
import { useAuth } from "@/data/auth";
import { useUserPlan } from "@/data/plan/useUserPlan";
import { useSubscriptions, monthlyTotal } from "@/data/subscriptions";
import { formatWon } from "@/lib/format";
import styles from "./Menu.module.css";

type MenuRoute = "subs" | "theme";

export interface MobileMenuProps {
  onNavigate: (route: MenuRoute) => void;
  onProfile: () => void;
}

/** 프로필 버튼으로 여는 메뉴 — 구독·알림·프로필·테마·도구. */
export const MobileMenu = ({ onNavigate, onProfile }: MobileMenuProps) => {
  const { user } = useAuth();
  const { isPro, isLoading: planLoading } = useUserPlan();
  const { all: subs } = useSubscriptions();
  const name = user?.displayName || user?.email?.split("@")[0] || "나";
  const email = user?.email ?? "게스트";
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
            {planLoading ? email : `${email} · ${isPro ? "Pro" : "무료 플랜"}`}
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
          {/* 알림 발송 기능이 아직 없다 — PC 설정 > 알림과 같은 "준비 중" 안내만 둔다. */}
          <li className={`${styles.row} ${styles.rowStatic}`}>
            <RowBody icon="bell" title="알림" sub="결제일 · 일정 알림은 준비 중이에요" />
          </li>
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
          {/* 연봉 계산기는 모바일 화면이 없다(/dashboard/* 는 모바일에서 이 앱으로 열린다). */}
          <li className={`${styles.row} ${styles.rowStatic}`}>
            <RowBody
              icon="coin"
              title="연봉 계산기"
              sub="실수령액 · 4대 보험 — PC 화면에서 쓸 수 있어요"
            />
          </li>
        </ul>
      </section>
    </div>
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
