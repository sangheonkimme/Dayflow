import { useEffect, useState } from "react";
import styles from "@/screens/settings/SettingsPage.module.css";
import { SettingRow } from "@/screens/settings/SettingRow";
import { useAuth } from "@/data/auth";
import { useUserPlan } from "@/data/plan/useUserPlan";

export const ProfileSection = () => {
  const { user, updateDisplayName } = useAuth();
  const plan = useUserPlan();
  const fallback = user?.email?.split("@")[0] ?? "방문자";
  const current = user?.displayName ?? fallback;

  const [draft, setDraft] = useState(current);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // user 가 늦게 로드되면 draft 도 맞춰준다 (단 사용자가 편집 중이면 덮어쓰지 않음)
  useEffect(() => {
    setDraft((d) => (d === "" || d === fallback ? current : d));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  const dirty = draft.trim() !== current && draft.trim().length > 0;

  const onSave = async () => {
    if (!dirty || saving) return;
    setSaving(true);
    setMsg(null);
    const r = await updateDisplayName(draft.trim());
    setSaving(false);
    setMsg({
      ok: r.ok,
      text: r.ok ? "저장됐어요." : (r.message ?? "저장에 실패했어요."),
    });
  };

  const avatarChar = (current[0] ?? "D").toUpperCase();
  // 사이드바와 같은 규칙 — 플랜을 모르는 동안엔 단정하지 않는다
  const planLabel = !user
    ? "로그인 필요"
    : plan.isLoading
      ? "플랜 확인 중"
      : plan.isPro
        ? "Pro 플랜"
        : "무료 플랜";

  return (
    <div className={styles.group}>
      <h3>프로필</h3>
      <div className={styles.profileHero}>
        <span className={styles.avatar} aria-hidden="true">
          {user?.avatarUrl ? (
            <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" />
          ) : (
            avatarChar
          )}
        </span>
        <div className={styles.profileMeta}>
          <span className={styles.profileName}>{current}</span>
          <span className={styles.profileSub}>
            {user?.email ?? "비로그인"} · {planLabel}
          </span>
        </div>
      </div>
      <SettingRow label="이름" sub="대시보드 인사말과 사이드바에 표시돼요">
        <div className={styles.inlineForm}>
          <input
            className={styles.setInput}
            aria-label="이름"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) void onSave();
            }}
            placeholder={fallback}
          />
          <button
            type="button"
            className="timer-btn primary"
            onClick={() => void onSave()}
            disabled={!dirty || saving}
          >
            {saving ? "저장 중…" : "저장"}
          </button>
        </div>
        {msg && (
          <div
            role="status"
            aria-live="polite"
            className={msg.ok ? styles.status : `${styles.status} ${styles.error}`}
          >
            {msg.text}
          </div>
        )}
      </SettingRow>
      <SettingRow label="이메일" sub="로그인에 쓰는 주소라 여기서는 바꿀 수 없어요">
        <input
          className={styles.setInput}
          aria-label="이메일"
          value={user?.email ?? ""}
          readOnly
          disabled
        />
      </SettingRow>
    </div>
  );
};
