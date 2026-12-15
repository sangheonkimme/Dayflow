"use client";
import { useState } from "react";
import { Button } from "@/components/ui";
import { useAuth } from "@/data/auth";
import {
  formatProviderLabel,
  providerAccountUrl,
  useAuthMethods,
} from "@/lib/auth/hasPassword";
import { Sheet } from "@/screens/mobile/sheets/Sheet";
import f from "./forms.module.css";
import styles from "./ChangePasswordSheet.module.css";

/**
 * 비밀번호 변경 — 가입 이메일로 재설정 링크를 보낸다 (useAuth().sendPasswordReset).
 *
 * 소셜 로그인 전용 계정은 비밀번호가 없어 링크가 오지 않는다(전송은 성공처럼 끝난다).
 * PC 보안 설정과 같은 useAuthMethods() 로 갈라 해당 계정 설정으로 안내한다.
 */
export interface ChangePasswordSheetProps {
  open: boolean;
  onClose: () => void;
}

export function ChangePasswordSheet({ open, onClose }: ChangePasswordSheetProps) {
  const { user, sendPasswordReset } = useAuth();
  const email = user?.email ?? "";
  const { hasPassword, providers, loading } = useAuthMethods();
  const oauthOnly = !loading && !hasPassword;
  const providerLabel = providers.map(formatProviderLabel).join(" · ") || "소셜";
  const linkProvider = providers.find((p) => providerAccountUrl(p));
  const accountUrl = linkProvider ? providerAccountUrl(linkProvider) : null;

  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [resent, setResent] = useState(false);
  const [error, setError] = useState("");

  const send = async (again: boolean) => {
    if (sending || !email) return;
    setSending(true);
    setError("");
    const res = await sendPasswordReset(email);
    setSending(false);
    if (!res.ok) {
      setError(res.message || "보내지 못했어요. 잠시 후 다시 시도해 주세요.");
      return;
    }
    setSent(true);
    if (again) setResent(true);
  };

  if (oauthOnly) {
    return (
      <Sheet
        open={open}
        onClose={onClose}
        title="비밀번호 변경"
        description={`${providerLabel} 계정으로 로그인 중이에요`}
        footer={
          accountUrl ? (
            <Button
              href={accountUrl}
              target="_blank"
              rel="noreferrer"
              variant="primary"
              size="lg"
              className={f.grow}
            >
              {formatProviderLabel(linkProvider ?? "")} 계정 설정 열기
            </Button>
          ) : (
            <Button size="lg" className={f.grow} onClick={onClose}>
              확인
            </Button>
          )
        }
      >
        <p className={styles.lead}>
          이 앱에는 따로 비밀번호가 없어요. 비밀번호는 {providerLabel} 계정 설정에서
          바꿔 주세요.
        </p>
      </Sheet>
    );
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="비밀번호 변경"
      description="이메일로 재설정 링크를 보내 드려요"
      error={error}
      footer={
        sent ? (
          <>
            <Button size="lg" onClick={() => void send(true)} disabled={sending || resent}>
              {resent ? "다시 보냈어요" : "다시 보내기"}
            </Button>
            <Button variant="primary" size="lg" className={f.grow} onClick={onClose}>
              확인
            </Button>
          </>
        ) : (
          <Button
            variant="primary"
            size="lg"
            className={f.grow}
            onClick={() => void send(false)}
            disabled={sending || !email}
          >
            {sending ? "보내는 중…" : "재설정 링크 보내기"}
          </Button>
        )
      }
    >
      <div className={styles.box}>
        <span className={styles.boxLabel}>받는 이메일</span>
        <span className={styles.email}>{email || "로그인 정보를 찾을 수 없어요"}</span>
      </div>
      {sent ? (
        <p className={styles.lead}>
          메일을 보냈어요. 받은 편지함에서 링크를 눌러 새 비밀번호를 정해 주세요. 메일이
          안 보이면 스팸함도 확인해 주세요.
        </p>
      ) : (
        <p className={styles.lead}>
          링크는 1시간 동안만 쓸 수 있어요. 본인이 요청하지 않았다면 메일을 무시해도 돼요.
        </p>
      )}
    </Sheet>
  );
}
