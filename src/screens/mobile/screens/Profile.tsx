import { STICKY_LIMIT } from "@/data/plan/sticky-limit";
import { useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { useAuth } from "@/data/auth";
import { PLAN_ACCESS_MESSAGE } from "@/data/plan/types";
import { usePlanAccess } from "@/data/plan/useUserPlan";
import { useTransactions } from "@/data/transactions";
import { pricePerPeriodLabel, TRIAL_DAYS } from "@/lib/payments/pricing";
import { MobileScreenState } from "@/screens/mobile/shared/MobileScreenState";
import { SubHeader } from "@/screens/mobile/shared/SubHeader";
import { DeleteAccountModal } from "@/screens/settings/DeleteAccountModal";
import {
  buildTransactionsCsv,
  exportFilename,
  triggerDownload,
} from "@/lib/exportData";
import { useDataModeStore } from "@/store/dataMode";
import styles from "./Profile.module.css";

const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "0.0.0";
const SUPPORT_EMAIL = "help@dayflow.app";
const DAY_MS = 86_400_000;

export interface ProfileScreenProps {
  onBack: () => void;
  onUpgrade: () => void;
  onEditProfile: () => void;
  onChangePassword: () => void;
}

/** 프로필 — 계정·플랜·데이터·앱 정보. 편집 시트는 MobileApp 이 띄운다. */
export const ProfileScreen = ({
  onBack,
  onUpgrade,
  onEditProfile,
  onChangePassword,
}: ProfileScreenProps) => {
  const auth = useAuth();
  const { user, signOut } = auth;
  const { access, liveAccount: hasLiveAccount, retry } = usePlanAccess(auth);
  const mode = useDataModeStore((s) => s.mode);
  const router = useRouter();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const { all: txns } = useTransactions();
  const name = user?.displayName || user?.email?.split("@")[0] || "나";
  const email = user?.email ?? "";
  const avatarChar = (name[0] ?? "나").toUpperCase();

  const stats = useMemo(() => {
    const now = new Date();
    const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    let monthCount = 0;
    let first = "";
    for (const t of txns) {
      if (t.date.startsWith(monthKey)) monthCount++;
      if (!first || t.date < first) first = t.date;
    }
    const daysSince = first
      ? Math.max(
          1,
          Math.floor((now.getTime() - new Date(`${first}T00:00:00`).getTime()) / DAY_MS) + 1,
        )
      : 0;
    return [
      { label: "이번 달 기록", val: monthCount, unit: "건" },
      { label: "전체 기록", val: txns.length, unit: "건" },
      { label: "기록 시작", val: daysSince, unit: "일째" },
    ];
  }, [txns]);

  const exportCsv = () =>
    triggerDownload(
      exportFilename("dayflow-transactions", "csv"),
      buildTransactionsCsv(txns),
      "text/csv",
    );

  const sync =
    mode === "mock"
      ? { sub: "체험 모드라 이 기기에만 잠시 저장돼요", state: "체험 중" }
      : user
        ? { sub: "로그인한 계정에 자동으로 저장돼요", state: "켜짐" }
        : { sub: "로그인하면 자동으로 저장돼요", state: "꺼짐" };

  return (
    <div>
      <SubHeader title="프로필" onBack={onBack} />

      <section className={styles.hero} aria-label="내 계정">
        <span className={styles.avatar} aria-hidden="true">
          {user?.avatarUrl ? (
            // 외부(OAuth) 아바타 — next/image 도메인 설정 없이 그대로 쓴다.
            <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" />
          ) : (
            avatarChar
          )}
        </span>
        <p className={styles.name}>{name}</p>
        {email && <p className={styles.email}>{email}</p>}
        {(access === "free" || access === "pro") && (
          <span className={styles.plan}>
            <Icon name={access === "pro" ? "starFilled" : "tag"} size={12} />
            {access === "pro" ? "Pro 플랜" : "무료 플랜"} · 스티커 {STICKY_LIMIT[access]}장
          </span>
        )}
      </section>

      <dl className={styles.stats}>
        {stats.map((s) => (
          <div key={s.label} className={styles.stat}>
            <dt>{s.label}</dt>
            <dd>
              {s.val.toLocaleString("ko-KR")}
              <small>{s.unit}</small>
            </dd>
          </div>
        ))}
      </dl>

      {(access === "checking" || access === "error") && (
        <MobileScreenState
          compact
          tone={access === "error" ? "error" : "status"}
          title={PLAN_ACCESS_MESSAGE[access]}
          onRetry={access === "error" ? retry : undefined}
          retryLabel="다시 확인"
        />
      )}

      {access === "free" && (
        <button type="button" className={styles.upgrade} onClick={onUpgrade}>
          <span className={styles.upgradeIco} aria-hidden="true">
            <Icon name="sparkle" size={18} />
          </span>
          <span className={styles.rowText}>
            <b>Pro로 업그레이드 · 스티커 {STICKY_LIMIT.pro}장</b>
            <small>
              {TRIAL_DAYS > 0 ? `${TRIAL_DAYS}일 무료 체험 · ` : ""}
              {pricePerPeriodLabel("month")}부터
            </small>
          </span>
          <Icon name="chevronRight" size={16} />
        </button>
      )}

      {user && (
        <Group title="계정">
          <li>
            <button type="button" className={styles.row} onClick={onEditProfile}>
              <RowBody icon="user" title="이름" sub={name} />
              <Icon name="chevronRight" size={16} />
            </button>
          </li>
          {email && (
            <li className={styles.row}>
              <RowBody icon="link" title="로그인 이메일" sub={email} />
            </li>
          )}
          {hasLiveAccount && (
            <li>
              <button type="button" className={styles.row} onClick={onChangePassword}>
                <RowBody icon="settings" title="비밀번호 변경" sub="이메일로 재설정 링크를 받아요" />
                <Icon name="chevronRight" size={16} />
              </button>
            </li>
          )}
        </Group>
      )}

      <Group title="데이터">
        <li className={styles.row}>
          <RowBody icon="upload" title="저장" sub={sync.sub} />
          <span className={styles.rowState}>{sync.state}</span>
        </li>
        <li>
          <button
            type="button"
            className={styles.row}
            onClick={exportCsv}
            disabled={txns.length === 0}
          >
            <RowBody
              icon="download"
              title="거래 내역 내보내기"
              sub={txns.length ? `CSV 파일 · ${txns.length.toLocaleString("ko-KR")}건` : "내보낼 거래가 없어요"}
            />
          </button>
        </li>
      </Group>

      <Group title="앱 정보">
        <li className={styles.row}>
          <RowBody icon="sparkle" title="버전" sub={`v${APP_VERSION}`} />
        </li>
        <li>
          <a href={`mailto:${SUPPORT_EMAIL}`} className={styles.row}>
            <RowBody icon="note" title="문의하기" sub={SUPPORT_EMAIL} />
            <Icon name="chevronRight" size={16} />
          </a>
        </li>
      </Group>

      {user && (
        <ul className={styles.group}>
          <li>
            <button
              type="button"
              className={`${styles.row} ${styles.danger}`}
              onClick={() => void signOut()}
            >
              <RowBody icon="logout" title="로그아웃" />
            </button>
          </li>
          {hasLiveAccount && (
            <li>
              <button
                type="button"
                className={`${styles.row} ${styles.danger}`}
                onClick={() => setDeleteOpen(true)}
              >
                <RowBody
                  icon="trash"
                  title="계정 삭제"
                  sub="모든 기록이 지워지고 되돌릴 수 없어요"
                />
              </button>
            </li>
          )}
        </ul>
      )}

      {deleteOpen && (
        <DeleteAccountModal
          onClose={() => setDeleteOpen(false)}
          onDeleted={() => router.replace("/")}
        />
      )}
    </div>
  );
};

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className={styles.section} aria-label={title}>
    <h2 className={styles.groupTitle}>{title}</h2>
    <ul className={styles.group}>{children}</ul>
  </section>
);

const RowBody = ({ icon, title, sub }: { icon: string; title: string; sub?: string }) => (
  <>
    <span className={styles.ico} aria-hidden="true">
      <Icon name={icon} size={16} />
    </span>
    <span className={styles.rowText}>
      <b>{title}</b>
      {sub && <small>{sub}</small>}
    </span>
  </>
);
