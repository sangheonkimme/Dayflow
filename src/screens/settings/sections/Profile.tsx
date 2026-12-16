import { useRef, useState } from "react";
import styles from "@/screens/settings/SettingsPage.module.css";
import { SettingRow } from "@/screens/settings/SettingRow";
import { useAuth } from "@/data/auth";
import { useUserPlan } from "@/data/plan/useUserPlan";
import { Button, Field } from "@/components/ui";

export const ProfileSection = () => {
  const { user, updateDisplayName } = useAuth();
  const plan = useUserPlan();
  const fallback = user?.email?.split("@")[0] ?? "방문자";
  const current = user?.displayName ?? fallback;

  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const pending = useRef(false);

  const value = draft ?? current;
  const dirty = value.trim() !== current && value.trim().length > 0;

  const onSave = async () => {
    if (!user || !dirty || pending.current) return;
    pending.current = true;
    setSaving(true);
    setMsg(null);
    try {
      const r = await updateDisplayName(value.trim());
      if (r.ok) setDraft(null);
      setMsg({
        ok: r.ok,
        text: r.ok ? "저장됐어요." : (r.message ?? "저장에 실패했어요."),
      });
    } catch {
      setMsg({ ok: false, text: "이름을 저장하지 못했어요. 잠시 후 다시 시도해 주세요." });
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  const avatarChar = (current[0] ?? "D").toUpperCase();
  // 사이드바와 같은 규칙 — 플랜을 모르는 동안엔 단정하지 않는다
  const planLabel = !user
    ? "로그인 필요"
    : plan.isLoading
      ? "플랜 확인 중"
      : plan.isPro
        ? "Pro 플랜"
        : plan.isError ? "플랜 확인 실패" : "무료 플랜";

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
          <Field
            label="이름"
            hideLabel
            className={styles.profileNameField}
            error={msg?.ok === false ? <span role="alert">{msg.text}</span> : undefined}
          >
            <input
              value={value}
              onChange={(e) => {
                setDraft(e.target.value);
                setMsg(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) void onSave();
              }}
              placeholder={fallback}
              disabled={!user || saving}
            />
          </Field>
          <Button
            variant="primary"
            onClick={() => void onSave()}
            disabled={!user || !dirty || saving}
          >
            {saving ? "저장 중…" : "저장"}
          </Button>
        </div>
        {msg?.ok && (
          <div role="status" className={styles.status}>{msg.text}</div>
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
