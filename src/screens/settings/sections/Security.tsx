"use client";

import { useRef, useState } from "react";
import styles from "@/screens/settings/SettingsPage.module.css";
import { SettingRow } from "@/screens/settings/SettingRow";
import { ToggleSwitch } from "@/screens/settings/ToggleSwitch";
import { useAuth } from "@/data/auth";
import { Button, Field } from "@/components/ui";
import { MIN_PASSWORD_LENGTH } from "@/screens/auth/useAuthForms";
import {
  formatProviderLabel,
  providerAccountUrl,
  useAuthMethods,
} from "@/lib/auth/hasPassword";

type PasswordField = "current" | "new" | "confirm";

/**
 * 보안 설정 — 앱 잠금(예정) + 비밀번호 변경.
 *
 * 비밀번호 변경은 이메일/비번 유저만 가능하다. OAuth 전용 유저에게는
 * 애초에 바꿀 비밀번호가 없어서 폼을 채워도 재인증 단계에서 실패한다.
 * DeleteAccountModal 과 같은 useAuthMethods() 로 인증 수단을 판별해
 * 폼을 잠그고 provider 계정 설정으로 안내한다.
 */
export const SecuritySection = () => {
  const { status, updatePassword, reauthenticate } = useAuth();
  const { hasPassword, providers, loading: methodsLoading } = useAuthMethods();
  const [current, setCurrent] = useState("");
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{
    ok: boolean;
    text: string;
    field?: PasswordField;
  } | null>(null);
  const pending = useRef(false);

  const authed = status === "authed";
  // 조회 전에는 기존 동작(비번 유저)을 가정 — 폼이 깜빡였다 잠기지 않도록.
  const oauthOnly = !methodsLoading && !hasPassword;
  const providerLabel = providers.map(formatProviderLabel).join(" · ");
  // 링크는 URL 을 아는 provider 중 첫 번째 하나만 — 안내가 목적이라 충분하고,
  // 링크 라벨은 providerLabel(전체 나열) 이 아니라 그 provider 로 맞춘다.
  const linkProvider = providers.find((p) => providerAccountUrl(p));
  const accountUrl = linkProvider ? providerAccountUrl(linkProvider) : null;
  const linkLabel = linkProvider ? formatProviderLabel(linkProvider) : "";
  const formDisabled = !authed || busy || methodsLoading || oauthOnly;
  const canSubmit = !formDisabled && current.length > 0 && pw.length > 0 && confirm.length > 0;

  const submit = async () => {
    if (!canSubmit || pending.current) return;
    setMsg(null);
    if (pw.length < MIN_PASSWORD_LENGTH) {
      setMsg({
        ok: false,
        field: "new",
        text: `새 비밀번호는 ${MIN_PASSWORD_LENGTH}자 이상으로 적어 주세요.`,
      });
      return;
    }
    if (pw !== confirm) {
      setMsg({ ok: false, field: "confirm", text: "두 비밀번호가 일치하지 않아요." });
      return;
    }
    pending.current = true;
    setBusy(true);
    try {
      const reauth = await reauthenticate(current);
      if (!reauth.ok) {
        setMsg({ ok: false, field: "current", text: reauth.message ?? "현재 비밀번호를 확인해 주세요." });
        return;
      }
      const res = await updatePassword(pw);
      if (!res.ok) {
        setMsg({ ok: false, text: res.message ?? "변경에 실패했어요." });
        return;
      }
      setCurrent("");
      setPw("");
      setConfirm("");
      setMsg({ ok: true, text: "비밀번호가 변경되었어요." });
    } catch {
      setMsg({ ok: false, text: "비밀번호를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요." });
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  const fieldError = (field: PasswordField) =>
    msg?.field === field ? <span role="alert">{msg.text}</span> : undefined;

  return (
    <>
      <div className={styles.group}>
        <h3>앱 잠금</h3>
        <SettingRow label="앱 진입 시 잠금" sub="시작할 때 인증 요구" comingSoon>
          <ToggleSwitch label="앱 진입 시 잠금" on={false} />
        </SettingRow>
        <SettingRow label="거래 화면 잠금" sub="거래 화면만 별도 잠금" comingSoon>
          <ToggleSwitch label="거래 화면 잠금" on={false} />
        </SettingRow>
        <SettingRow label="자동 잠금 시간" comingSoon>
          <select className={styles.setInput} defaultValue="5" aria-label="자동 잠금 시간">
            <option value="0">즉시</option>
            <option value="1">1분 후</option>
            <option value="5">5분 후</option>
            <option value="30">30분 후</option>
          </select>
        </SettingRow>
      </div>
      <div className={styles.group}>
        <h3>인증</h3>
        {oauthOnly && (
          <p className={styles.oauthNote}>
            {providerLabel || "소셜"} 계정으로 로그인 중이라 이 앱에는 비밀번호가
            없어요. 비밀번호는 {providerLabel || "소셜"} 계정 설정에서 관리해주세요.
            {accountUrl && (
              <>
                {" "}
                <a
                  href={accountUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`${linkLabel} 계정 설정에서 비밀번호 관리 (새 창에서 열림)`}
                >
                  {linkLabel} 계정 설정 열기 ↗
                </a>
              </>
            )}
          </p>
        )}
        <form className={styles.pwForm} aria-busy={busy || methodsLoading} onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}>
          <Field label="현재 비밀번호" error={fieldError("current")}>
            <input
              type="password"
              value={current}
              onChange={(e) => { setCurrent(e.target.value); setMsg(null); }}
              placeholder="변경 전 본인 확인"
              autoComplete="current-password"
              disabled={formDisabled}
            />
          </Field>
          <Field label="새 비밀번호" error={fieldError("new")}>
            <input
              type="password"
              value={pw}
              onChange={(e) => { setPw(e.target.value); setMsg(null); }}
              placeholder={`${MIN_PASSWORD_LENGTH}자 이상`}
              autoComplete="new-password"
              disabled={formDisabled}
            />
          </Field>
          <Field label="새 비밀번호 확인" error={fieldError("confirm")}>
            <input
              type="password"
              value={confirm}
              onChange={(e) => { setConfirm(e.target.value); setMsg(null); }}
              autoComplete="new-password"
              disabled={formDisabled}
            />
          </Field>
          <div className={styles.pwActions}>
            <Button type="submit" variant="primary" disabled={!canSubmit}>
              {busy ? "변경 중…" : "비밀번호 변경"}
            </Button>
            {!authed && (
              <small className={styles.status}>로그인 후 변경할 수 있어요.</small>
            )}
            {authed && methodsLoading && (
              <small className={styles.status} role="status">로그인 방법을 확인하고 있어요…</small>
            )}
            {msg && !msg.field && (
              <small
                role={msg.ok ? "status" : "alert"}
                className={msg.ok ? styles.status : `${styles.status} ${styles.error}`}
              >
                {msg.text}
              </small>
            )}
          </div>
        </form>
        <SettingRow label="생체 인증" sub="Face ID / 지문" comingSoon>
          <ToggleSwitch label="생체 인증" on={false} />
        </SettingRow>
        <SettingRow label="2단계 인증" sub="이메일 OTP" comingSoon>
          <ToggleSwitch label="2단계 인증" on={false} />
        </SettingRow>
      </div>
    </>
  );
};
