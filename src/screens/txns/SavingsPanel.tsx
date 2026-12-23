import { useState } from "react";
import { Button, Field, formatAmount } from "@/components/ui";
import { useSavingsGoals } from "@/data/useSavingsGoals";
import { savingsProgress, type SavingsGoal } from "@/lib/savings";
import styles from "./LedgerTools.module.css";

export function SavingsPanel() {
  const { goals, busy, error, save, today, pro } = useSavingsGoals();
  const [editing, setEditing] = useState<SavingsGoal>();
  const [remove, setRemove] = useState("");
  const [message, setMessage] = useState("");
  const full = !pro && goals.length > 0;
  function reset() { setEditing(undefined); setRemove(""); setMessage(""); }
  return (
    <div className={styles.panel}>
      <strong>저축 목표 · {goals.length}개</strong>
      <p className={styles.hint}>현재까지 모은 금액을 직접 입력해요. 이번 달부터 목표일이 있는 달까지 남은 금액을 나눠 계산합니다.</p>
      {error && <p role="alert" className={styles.alert}>{error} <Button size="sm" disabled={busy}
        onClick={async () => { if (await save()) reset(); }}>다시 확인</Button></p>}
      {goals.map((goal, index) => {
        const { percent, remaining, monthly } = savingsProgress(goal, today);
        const paused = !pro && index > 0;
        return (
          <div className={styles.row} key={goal.id}>
            <div className={styles.info}>
              <b>{goal.name} · {percent}%</b>
              <progress aria-label={goal.name + " 달성률"} value={Math.min(goal.saved, goal.target)} max={goal.target} />
              <span>{formatAmount(goal.saved)} / {formatAmount(goal.target)} · {goal.deadline}까지</span>
              <span>{!remaining ? "목표 달성!" : monthly === null ? "기한 지남 · " + formatAmount(remaining) + " 남음" :
                formatAmount(remaining) + " 남음 · 매월 " + formatAmount(monthly) + " 필요"}</span>
              {paused && <span>무료 한도 초과로 보관 중</span>}
            </div>
            {remove === goal.id ? <>
              <Button size="sm" disabled={busy} onClick={reset}>취소</Button>
              <Button size="sm" variant="danger" disabled={busy} onClick={async () => {
                if (await save({ goal })) reset();
              }}>삭제 확정</Button>
            </> : <>
              <Button size="sm" disabled={busy || paused} onClick={() => { reset(); setEditing(goal); }}>목표 수정</Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => { reset(); setRemove(goal.id); }}>삭제</Button>
            </>}
          </div>
        );
      })}
      {full && !editing ? <p className={styles.hint}>무료 플랜은 목표 1개, Pro는 개수 제한 없이 관리할 수 있어요.</p> :
        <form key={editing?.id ?? "new"} className={styles.form} onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          const name = String(data.get("name")).trim();
          const target = Number(data.get("target"));
          const saved = Number(data.get("saved"));
          const deadline = String(data.get("deadline"));
          if (!name || target < 1) { setMessage("목표 이름과 1원 이상의 목표 금액을 입력해 주세요."); return; }
          if (await save({ goal: editing, values: { name, target, saved, deadline } })) {
            form.reset(); reset();
          }
        }}>
          <Field label="목표 이름"><input required name="name" maxLength={60} defaultValue={editing?.name} placeholder="예: 여행 경비" /></Field>
          <Field label="목표 금액" trailing="원"><input required name="target" inputMode="numeric" pattern="[0-9]{1,12}" maxLength={12} defaultValue={editing?.target} /></Field>
          <Field label="모은 금액" trailing="원"><input name="saved" inputMode="numeric" pattern="[0-9]{1,12}" maxLength={12} defaultValue={editing?.saved} placeholder="0" /></Field>
          <Field label="목표일"><input name="deadline" required type="date" min={today} max="9999-12-31" defaultValue={editing?.deadline} /></Field>
          {message && <span role="alert">{message}</span>}
          {editing && <Button disabled={busy} onClick={reset}>취소</Button>}
          <Button disabled={busy || !!error} type="submit" variant="primary">{editing ? "목표 저장" : "목표 추가"}</Button>
        </form>}
    </div>
  );
}
