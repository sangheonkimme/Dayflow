"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/Icon";
import { Modal } from "@/components/Modal";
import { Amount, Button, Field, IconButton } from "@/components/ui";
import { TRANSACTION_IMPORT_LIMIT } from "@/data/source/types";
import { useTransactionImport } from "@/hooks/useTransactionImport";
import { ImportPreview } from "./ImportPreview";
import styles from "./TransactionImport.module.css";

interface Props {
  onClose: () => void;
  onImported: (month: string) => void;
}

type Leave = "close" | "back";

export function TransactionImport({ onClose, onImported }: Props) {
  const flow = useTransactionImport();
  const { saved, review, summary, busy, error } = flow;
  const [dragging, setDragging] = useState(false);
  const [confirmUndo, setConfirmUndo] = useState(false);
  // 미리보기에서 고친 내용이 있으면 닫거나 다시 붙여넣기 전에 한 번 묻는다.
  const [confirmLeave, setConfirmLeave] = useState<Leave | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const title = saved ? "가져오기 결과" : review ? "거래 미리보기" : "은행 거래 가져오기";
  const subtitle = review ? `거래 ${review.rows.length}건을 읽었어요.` : "출금·입금 두 열 또는 부호가 있는 거래금액 한 열을 지원해요.";

  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [title]);

  function finish() {
    if (saved?.length) {
      const newest = saved.reduce((a, b) => a.date > b.date ? a : b);
      onImported(newest.date.slice(0, 7));
    }
    onClose();
  }

  function leave(action: Leave) {
    if (busy) return;
    // 확인 문구가 떠 있을 때 Esc 나 닫기를 다시 누르면 확인만 거둔다.
    if (confirmLeave) return setConfirmLeave(null);
    if (review && flow.dirty) return setConfirmLeave(action);
    if (action === "back") flow.back();
    else finish();
  }

  function confirmed() {
    const action = confirmLeave;
    setConfirmLeave(null);
    if (action === "back") flow.back();
    else finish();
  }

  function showInvalid() {
    const target = body.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    target?.scrollIntoView({ block: "center" });
    target?.focus({ preventScroll: true });
  }

  function read(files: FileList | null) {
    if (!files?.length || busy) return;
    if (files.length > 1) return flow.setError("한 번에 파일 하나만 선택해 주세요.");
    void flow.analyze(files[0]);
  }

  return createPortal(
    <Modal label="거래 가져오기" className={styles.panel} overlayClassName={styles.overlay} onClose={() => leave("close")}>
      <div className="modal-head">
        <div>
          <h3 ref={heading} tabIndex={-1} aria-live="polite">{title}</h3>
          {!saved && <small>{subtitle}</small>}
        </div>
        <IconButton variant="ghost" aria-label="가져오기 닫기" onClick={() => leave("close")} disabled={busy}>
          <Icon name="close" size={20} />
        </IconButton>
      </div>

      <div className={styles.body} key={title} ref={body}>
        {saved ? (
          <div className={styles.receipt} role="status">
            <Icon name="check" size={32} />
            <strong>{saved.length ? `${saved.length}건을 가져왔어요` : "이번에 가져온 거래를 모두 되돌렸어요"}</strong>
            {saved.length > 0 && (
              <p>{confirmUndo
                ? "이번에 추가한 거래만 삭제할까요? 기존 거래는 그대로 남아요."
                : "이 창을 닫기 전까지 이번에 가져온 거래를 한 번에 되돌릴 수 있어요."}</p>
            )}
          </div>
        ) : review ? (
          <ImportPreview review={review} changeRows={flow.changeRows} busy={busy} />
        ) : (
          <>
            <Field label="거래내역 붙여넣기" hint="열 제목을 포함해 복사해 주세요. 세로줄(|), 탭, 쉼표로 구분된 표를 읽어요.">
              <textarea
                rows={6}
                spellCheck={false}
                autoComplete="off"
                disabled={busy}
                placeholder={"거래일시 | 적요 | 기재내용 | 찾으신금액 | 맡기신금액\n2026.12.16 08:30 | 카드 | 아침 커피 | 4,500 | 0"}
                value={flow.text}
                onChange={(e) => { flow.setText(e.target.value); flow.setError(""); }}
              />
            </Field>
            <input
              ref={fileInput}
              type="file"
              hidden
              aria-label="은행 거래 파일"
              accept=".txt,.csv,.tsv"
              onChange={(e) => { read(e.target.files); e.target.value = ""; }}
            />
            <button
              type="button"
              className={styles.drop}
              data-active={dragging}
              disabled={busy}
              onClick={() => fileInput.current?.click()}
              onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => { event.preventDefault(); setDragging(false); read(event.dataTransfer.files); }}
            >
              <Icon name="upload" size={22} />
              <strong>파일 선택 또는 여기에 놓기</strong>
              <span>TXT · CSV · TSV &nbsp; 최대 1MB · {TRANSACTION_IMPORT_LIMIT}건</span>
            </button>
            <p className={styles.hint}>원본은 이 기기에서만 읽어요. 잔액과 취급기관은 저장하지 않아요.</p>
          </>
        )}
      </div>

      {error && <p role="alert" className={styles.error}>{error}</p>}
      <div className={`modal-foot ${styles.footer}`}>
        {saved ? (
          <>
            {saved.length > 0 && (
              <Button disabled={busy} variant={confirmUndo ? "secondary" : "ghost"} onClick={() => setConfirmUndo(!confirmUndo)}>
                {confirmUndo ? "취소" : "가져오기 되돌리기"}
              </Button>
            )}
            {confirmUndo && saved.length > 0 ? (
              <Button variant="danger" disabled={busy} onClick={flow.undo}>
                {busy ? "되돌리는 중…" : `${saved.length}건 삭제`}
              </Button>
            ) : <Button variant="primary" onClick={finish}>{saved.length ? "내역 보기" : "닫기"}</Button>}
          </>
        ) : review && confirmLeave ? (
          <>
            <p className={styles.leave} role="alert">
              고친 내용이 사라져요. {confirmLeave === "back" ? "다시 붙여넣을까요?" : "창을 닫을까요?"}
            </p>
            <Button variant="ghost" autoFocus onClick={() => setConfirmLeave(null)}>계속 고치기</Button>
            <Button variant="danger" onClick={confirmed}>{confirmLeave === "back" ? "다시 붙여넣기" : "닫기"}</Button>
          </>
        ) : review ? (
          <>
            <div className={styles.total}>
              <span className={styles.sums} aria-live="polite">
                <span>수입 <Amount value={summary.income} type="in" /></span>
                <span>지출 <Amount value={summary.expense} type="out" /></span>
              </span>
              {summary.invalidCount > 0 && (
                <button type="button" className={styles.blocked} onClick={showInvalid}>
                  거래명이 빈 {summary.invalidCount}건을 채워 주세요
                </button>
              )}
            </div>
            <Button variant="ghost" disabled={busy} onClick={() => leave("back")}>다시 붙여넣기</Button>
            <Button variant="primary" disabled={busy || !summary.items.length || summary.invalid} onClick={flow.save}>
              {busy ? "저장 중…" : `${summary.items.length}건 가져오기`}
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" disabled={busy} onClick={() => leave("close")}>취소</Button>
            <Button variant="primary" disabled={busy || !flow.text.trim()} onClick={() => void flow.analyze()}>
              {busy ? "읽는 중…" : "거래 분석하기"}
            </Button>
          </>
        )}
      </div>
    </Modal>, document.body,
  );
}
