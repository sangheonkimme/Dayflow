"use client";
// PC 셸 — 사이드바 · 상단 줄 · 로딩 화면 (docs/redesign-2026-12.md §5.1, §5.2-1).
import Link from "next/link";
import { useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { Button, Field, IconButton } from "@/components/ui";
import { DOW, toLocalYmd } from "@/lib/date";
import { useAuth } from "@/data/auth";
import { useUserPlan } from "@/data/plan/useUserPlan";
import { BILLING_UNIT, TRIAL_DAYS, priceLabel } from "@/lib/payments/pricing";
import { IMAGE_TOOLS_PUBLIC } from "@/lib/feature-flags";
import { navKeyToHref, type NavKey } from "@/lib/nav";
import s from "@/components/Shell.module.css";

// ============================================================
// 2단 틀 (사이드바 칸 + 본문 칸)
// ============================================================
interface AppFrameProps {
  /** 왼쪽 칸 (<Sidebar />) */
  sidebar: ReactNode;
  /** 본문 칸 맨 위 띠 (데모 배너 등). 사이드바 높이를 밀어내지 않도록 본문 칸 안에 둔다. */
  top?: ReactNode;
  /** 본문 (<main>) */
  children: ReactNode;
}

function AppFrame({ sidebar, top, children }: AppFrameProps) {
  return (
    <div className={`app ${s.frame}`}>
      {sidebar}
      <div className={s.column}>
        {top}
        {children}
      </div>
    </div>
  );
}

function BrandMark() {
  return (
    <span className={s.brandMark} aria-hidden="true">
      D
    </span>
  );
}

// ============================================================
// SIDEBAR
// ============================================================
interface NavItem {
  key: NavKey;
  icon: string;
  label: string;
}

interface NavGroup {
  id: string;
  /** 없으면 그룹 제목 없이 항목만 (홈) */
  label?: string;
  items: NavItem[];
}

// 환경설정은 하단 사용자 행의 버튼으로 들어간다 (내비 항목 아님).
const NAV_GROUPS: readonly NavGroup[] = [
  { id: "home", items: [{ key: "home", icon: "home", label: "홈" }] },
  {
    id: "money",
    label: "머니",
    items: [
      { key: "txns", icon: "receipt", label: "거래" },
      { key: "subs", icon: "repeat", label: "정기구독" },
    ],
  },
  {
    id: "daily",
    label: "일상",
    items: [
      { key: "calendar", icon: "cal", label: "캘린더" },
      { key: "memo", icon: "note", label: "메모" },
    ],
  },
  {
    id: "tools",
    label: "도구",
    items: [
      { key: "salary", icon: "coin", label: "연봉 계산기" },
      { key: "loan", icon: "calculator", label: "대출 이자 계산기" },
      ...(IMAGE_TOOLS_PUBLIC
        ? [
            { key: "crop", icon: "crop", label: "이미지 자르기" } as const,
            { key: "pdf", icon: "pdf", label: "이미지 → PDF" } as const,
          ]
        : []),
    ],
  },
];

const SETTINGS_HREF = navKeyToHref("settings");
/** 설정 화면의 "계정 · 결제" 탭 (SettingsPage 의 ?tab= 쿼리) */
const PLAN_HREF = `${SETTINGS_HREF}?tab=account`;

/** "3일 무료 체험 · 월 ₩3,900" — 값은 lib/payments/pricing 에서만 읽는다. */
const PRO_OFFER = [
  TRIAL_DAYS > 0 ? `${TRIAL_DAYS}일 무료 체험` : null,
  `${BILLING_UNIT.month} ${priceLabel("month")}`,
]
  .filter(Boolean)
  .join(" · ");

interface SidebarProps {
  /** 현재 화면의 내비 키 (lib/nav 의 pathToNavKey). 없으면 null. */
  active: NavKey | null;
}

function Sidebar({ active }: SidebarProps) {
  const { user, signOut } = useAuth();
  const plan = useUserPlan();
  const groupIdBase = useId();

  const displayName =
    user?.displayName || user?.email?.split("@")[0] || "방문자";
  const avatarChar = (displayName[0] ?? "D").toUpperCase();
  const planLabel = !user
    ? "로그인 필요"
    : plan.isLoading
      ? "플랜 확인 중"
      : plan.isPro
        ? "Pro 플랜"
        : "무료 플랜";
  // 플랜을 확실히 알 때만 안내한다 (로딩·오류 중엔 Pro 사용자에게 잘못 뜰 수 있음).
  const showProCard =
    !!user && !plan.isLoading && !plan.isError && !plan.isPro;

  return (
    <aside className={s.sidebar}>
      <Link href={navKeyToHref("home")} className={s.brand}>
        <BrandMark />
        <span className={s.brandName}>Dayflow</span>
      </Link>

      <nav aria-label="주 메뉴" className={s.nav}>
        {NAV_GROUPS.map((g) => {
          const labelId = g.label ? `${groupIdBase}-${g.id}` : undefined;
          return (
            <div key={g.id} className={s.navGroup}>
              {g.label && (
                <p id={labelId} className={s.groupLabel}>
                  {g.label}
                </p>
              )}
              <ul className={s.navList} aria-labelledby={labelId}>
                {g.items.map((it) => (
                  <li key={it.key}>
                    <Link
                      href={navKeyToHref(it.key)}
                      className={s.navItem}
                      aria-current={active === it.key ? "page" : undefined}
                    >
                      <Icon name={it.icon} size={18} />
                      <span className={s.navLabel}>{it.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className={s.foot}>
        {showProCard && (
          <Link href={PLAN_HREF} className={s.proCard}>
            <span className={s.proTitle}>Dayflow Pro</span>
            <span className={s.proSub}>{PRO_OFFER}</span>
            <Icon name="chevronRight" size={16} className={s.proChevron} />
          </Link>
        )}

        <div className={s.user}>
          <span className={s.avatar} aria-hidden="true">
            {user?.avatarUrl ? (
              <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" />
            ) : (
              avatarChar
            )}
          </span>
          <span className={s.userMeta}>
            <span className={s.userName}>{displayName}</span>
            <span className={s.userPlan}>{planLabel}</span>
          </span>
          <IconButton
            href={SETTINGS_HREF}
            size="sm"
            variant="ghost"
            aria-label="환경설정"
            title="환경설정"
            aria-current={active === "settings" ? "page" : undefined}
            className={s.footButton}
          >
            <Icon name="settings" size={18} />
          </IconButton>
          {user && (
            <IconButton
              size="sm"
              variant="ghost"
              aria-label="로그아웃"
              title="로그아웃"
              onClick={() => void signOut()}
              className={s.footButton}
            >
              <Icon name="logout" size={18} />
            </IconButton>
          )}
        </div>
      </div>
    </aside>
  );
}

// ============================================================
// TOPBAR — 홈 상단 줄. 표시 전용: 값과 동작은 모두 props 로 받는다.
// ============================================================
const DEFAULT_HEADLINE = "오늘도 차근차근 적어봐요";

interface TopbarProps {
  /** 제목. 없거나 빈 문자열이면 "오늘도 차근차근 적어봐요" */
  headline?: string;
  /** 빠른 기록 입력에서 Enter. 주면 입력칸이 보이고, 호출 뒤 입력칸을 비운다. */
  onQuickEntry?: (text: string) => void;
  /** 검색 버튼(⌘K). 주면 버튼이 보인다. */
  onSearch?: () => void;
  /** 현재 다크 모드 여부 — 테마 버튼 아이콘·이름에 쓴다. */
  dark?: boolean;
  /** 테마 전환. 주면 버튼이 보인다. */
  onToggleDark?: () => void;
  /** 오른쪽 끝에 놓을 요소 (예: 집중 타이머 팝오버 버튼) */
  timerSlot?: ReactNode;
}

function formatToday(d: Date): string {
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${DOW[d.getDay()]}요일`;
}

function Topbar({
  headline,
  onQuickEntry,
  onSearch,
  dark,
  onToggleDark,
  timerSlot,
}: TopbarProps) {
  const today = new Date();
  const themeLabel = dark ? "라이트 모드로 바꾸기" : "다크 모드로 바꾸기";

  return (
    <header className={s.topbar}>
      <div className={s.topbarTitle}>
        <time className={s.topbarDate} dateTime={toLocalYmd(today)}>
          {formatToday(today)}
        </time>
        <h1 className={s.topbarHeadline}>{headline || DEFAULT_HEADLINE}</h1>
      </div>

      <div className={s.topbarActions}>
        {onQuickEntry && <QuickEntry onSubmit={onQuickEntry} />}
        {onSearch && (
          <Button
            variant="secondary"
            onClick={onSearch}
            aria-keyshortcuts="Meta+K Control+K"
          >
            <Icon name="search" size={16} />
            검색
            <kbd className={s.kbd} aria-hidden="true">
              ⌘K
            </kbd>
          </Button>
        )}
        {onToggleDark && (
          <IconButton
            aria-label={themeLabel}
            title={themeLabel}
            onClick={onToggleDark}
          >
            <Icon name={dark ? "sun" : "moon"} size={18} />
          </IconButton>
        )}
        {timerSlot}
      </div>
    </header>
  );
}

function QuickEntry({ onSubmit }: { onSubmit: (text: string) => void }) {
  const [value, setValue] = useState("");

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    // 한글 조합 중 Enter(조합 확정)는 기록으로 보지 않는다.
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    const text = value.trim();
    if (!text) return;
    e.preventDefault();
    onSubmit(text);
    setValue("");
  };

  return (
    <Field
      label="빠른 기록"
      hideLabel
      leading={<Icon name="plus" size={16} />}
      className={s.quickEntry}
    >
      <input
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="점심 9500 — 한 줄로 기록해요"
        autoComplete="off"
        enterKeyHint="done"
      />
    </Field>
  );
}

// ============================================================
// LOADING — 첫 화면(로고 + 뼈대) / 본문 자리 뼈대
// ============================================================
function LoadingScreen() {
  return (
    <div className={s.splash} role="status">
      <span className={s.srOnly}>불러오는 중이에요</span>
      <div className={s.splashBrand} aria-hidden="true">
        <BrandMark />
        <span className={s.brandName}>Dayflow</span>
      </div>
      <div className={s.splashBones} aria-hidden="true">
        <span className={s.bone} />
        <span className={s.bone} />
        <span className={`${s.bone} ${s.boneShort}`} />
      </div>
    </div>
  );
}

function PageSkeleton() {
  return (
    <div className={s.pageSkeleton} role="status">
      <span className={s.srOnly}>불러오는 중이에요</span>
      <div className={s.pageSkeletonBody} aria-hidden="true">
        <span className={`${s.bone} ${s.boneTitle}`} />
        <div className={s.boneRow}>
          <span className={`${s.bone} ${s.boneCard} ${s.boneWide}`} />
          <span className={`${s.bone} ${s.boneCard}`} />
        </div>
        <span className={`${s.bone} ${s.bonePanel}`} />
      </div>
    </div>
  );
}

export { AppFrame, Sidebar, Topbar, LoadingScreen, PageSkeleton };
export type { AppFrameProps, SidebarProps, TopbarProps };
