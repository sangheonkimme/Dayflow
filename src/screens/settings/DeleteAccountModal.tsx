import { useRef, useState } from "react";
import { Modal } from "@/components/Modal";
import { Button } from "@/components/ui";
import styles from "@/screens/settings/SettingsPage.module.css";
import { useAuth } from "@/data/auth";
import { formatProviderLabel, useAuthMethods } from "@/lib/auth/hasPassword";

const CONFIRM_WORD = "삭제";

/**
 * 회원 탈퇴 확인 모달.
 *
 * 인증 수단에 따라 게이트가 갈린다.
 * - 이메일/비번 유저: 경고 확인 + "삭제" 입력 + 현재 비밀번호 재인증 (3중).
 * - OAuth 전용 유저: 비밀번호가 없어 재인증이 불가능하므로 스킵하고
 *   경고 확인 + "삭제" 입력 (2중). 로그인 세션 자체가 본인 확인 역할.
 *
 * 통과 시 Edge Function 으로 계정 삭제 후 onDeleted 콜백.
 */
export const DeleteAccountModal = ({
  onClose,
  onDeleted,
}: {
  onClose: () => void;
  onDeleted: () => void;
}) => {
  const { reauthenticate, deleteAccount } = useAuth();
  const { hasPassword, providers, loading } = useAuthMethods();
  const [password, setPassword] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef(false);

  const oauthOnly = !loading && !hasPassword;
  const providerLabel = providers.map(formatProviderLabel).join(" · ");

  const canSubmit =
    !busy &&
    !loading &&
    confirmText.trim() === CONFIRM_WORD &&
    (oauthOnly || password.length > 0);

  const submit = async () => {
    if (!canSubmit || pending.current) return;
    pending.current = true;
    setError(null);
    setBusy(true);
    try {
      if (!oauthOnly) {
        const reauth = await reauthenticate(password);
        if (!reauth.ok) {
          setError(reauth.message ?? "재인증에 실패했어요.");
          return;
        }
      }
      const result = await deleteAccount();
      if (!result.ok) {
        setError(result.message ?? "탈퇴에 실패했어요.");
        return;
      }
      onDeleted();
    } catch {
      setError("계정을 삭제하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const close = () => { if (!pending.current) onClose(); };

  return (
    <Modal label="계정 삭제" open onClose={close}>
      <div className="modal-head">
        <div>
          <h3 id="del-account-title">정말 계정을 삭제할까요?</h3>
          <small>되돌릴 수 없는 작업이에요</small>
        </div>
      </div>
      <div className="modal-body">
        <p className={styles.modalText}>
          가계부·메모·일정 등 <b>모든 데이터가 영구 삭제</b>되며 복구할 수
          없어요. 계속하려면 아래에 <b>{CONFIRM_WORD}</b> 를 입력
          {oauthOnly ? "해 주세요." : "하고 현재 비밀번호로 본인 확인을 해 주세요."}
        </p>

        {oauthOnly && (
          <p className={styles.modalNote}>
            {providerLabel || "소셜"} 계정으로 로그인 중이라 비밀번호가 없어요.
            로그인된 상태 자체가 본인 확인이라 확인 문구만 입력하면 바로
            삭제돼요.
          </p>
        )}

        <div className="field">
          <label htmlFor="del-confirm-text">확인 문구</label>
          <input
            id="del-confirm-text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={`"${CONFIRM_WORD}" 입력`}
            disabled={busy || loading}
            autoComplete="off"
          />
        </div>
        {!oauthOnly && (
          <div className="field">
            <label htmlFor="del-password">현재 비밀번호</label>
            <input
              id="del-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy || loading}
              autoComplete="current-password"
            />
          </div>
        )}

        {error && (
          <p className={styles.modalError} role="alert">
            {error}
          </p>
        )}
      </div>
      <div className="modal-foot">
        <Button onClick={close} disabled={busy}>
          취소
        </Button>
        <Button
          variant="danger"
          onClick={() => void submit()}
          disabled={!canSubmit}
        >
          {busy ? "삭제 중…" : loading ? "확인 중…" : "영구 삭제"}
        </Button>
      </div>
    </Modal>
  );
};
