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

export function TransactionImport({ onClose, onImported }: Props) {
  const flow = useTransactionImport();
  const { saved, review, summary, busy, error } = flow;
  const [dragging, setDragging] = useState(false);
  const [confirmUndo, setConfirmUndo] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const title = saved ? "가져오기 결과" : review ? "거래 미리보기" : "은행 거래 가져오기";

  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [title]);

  function close() {
    if (busy) return;
    if (saved?.length) {
      const newest = saved.reduce((a, b) => a.date > b.date ? a : b);
      onImported(newest.date.slice(0, 7));
    }
    onClose();
  }

  function read(files: FileList | null) {
    if (!files?.length || busy) return;
    if (files.length > 1) return flow.setError("한 번에 파일 하나만 선택해 주세요.");
    void flow.analyze(files[0]);
  }

  return createPortal(
    <Modal label="거래 가져오기" className={styles.panel} overlayClassName={styles.overlay} onClose={close}>
      <div className="modal-head">
        <div>
          <h3 ref={heading} tabIndex={-1} aria-live="polite">{title}</h3>
          {!saved && <small>{review ? "선택한 거래만 저장해요." : "출금·입금 두 열 또는 부호가 있는 거래금액 한 열을 지원해요."}</small>}
        </div>
        <IconButton variant="ghost" aria-label="가져오기 닫기" onClick={close} disabled={busy}>
          <Icon name="close" size={20} />
        </IconButton>
      </div>

      <div className={styles.body} key={title}>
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
            <p className={styles.note}>원본은 이 기기에서만 읽어요. 잔액과 취급기관은 저장하지 않아요.</p>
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
            ) : <Button variant="primary" onClick={close}>{saved.length ? "내역 보기" : "닫기"}</Button>}
          </>
        ) : review ? (
          <>
            <div className={styles.total} aria-live="polite">
              <span>수입 <Amount value={summary.income} type="in" /></span>
              <span>지출 <Amount value={summary.expense} type="out" /></span>
            </div>
            <Button variant="ghost" disabled={busy} onClick={flow.back}>이전</Button>
            <Button variant="primary" disabled={busy || !summary.items.length || summary.invalid} onClick={flow.save}>
              {busy ? "저장 중…" : `${summary.items.length}건 가져오기`}
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" disabled={busy} onClick={close}>취소</Button>
            <Button variant="primary" disabled={busy || !flow.text.trim()} onClick={() => void flow.analyze()}>
              {busy ? "읽는 중…" : "거래 분석하기"}
            </Button>
          </>
        )}
      </div>
    </Modal>, document.body,
  );
}
