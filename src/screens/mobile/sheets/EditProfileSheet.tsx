"use client";
import { useId, useState, type FormEvent } from "react";
import { Button, Field } from "@/components/ui";
import { useAuth } from "@/data/auth";
import { showToast } from "@/screens/mobile/shared/Toast";
import { Sheet } from "@/screens/mobile/sheets/Sheet";
import f from "./forms.module.css";

// 이름 바꾸기. 저장 → useAuth().updateDisplayName (auth 메타데이터 + profiles.display_name).

export interface EditProfileSheetProps {
  open: boolean;
  onClose: () => void;
}

export function EditProfileSheet({ open, onClose }: EditProfileSheetProps) {
  const { user, updateDisplayName } = useAuth();
  const formId = useId();
  const current = user?.displayName ?? "";
  const [name, setName] = useState(current);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const next = name.trim();
    if (!next) {
      setError("이름을 적어 주세요");
      return;
    }
    if (next === current) {
      onClose();
      return;
    }
    setBusy(true);
    setError("");
    const res = await updateDisplayName(next);
    if (res.ok) {
      showToast("이름을 바꿨어요");
      onClose();
      return;
    }
    setError(res.message ?? "저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
    setBusy(false);
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="이름 바꾸기"
      description="홈 인사와 프로필에 보이는 이름이에요"
      footer={
        <Button
          type="submit"
          form={formId}
          variant="primary"
          size="lg"
          className={f.grow}
          disabled={busy}
        >
          {busy ? "저장 중…" : "저장"}
        </Button>
      }
    >
      <form id={formId} className={f.form} onSubmit={(e) => void submit(e)} noValidate>
        <Field label="이름" error={error}>
          <input
            value={name}
            autoComplete="nickname"
            enterKeyHint="done"
            maxLength={30}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError("");
            }}
          />
        </Field>
        {user?.email && <p className={f.hint}>로그인 이메일 {user.email} 은 바꿀 수 없어요.</p>}
      </form>
    </Sheet>
  );
}
