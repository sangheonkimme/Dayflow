import { SavingsPanel } from "./SavingsPanel";
import { CategoryPanel, PaymentSuggestions } from "./LedgerAutomation";
import { useMemo, useState } from "react";
import { Button, Field, formatAmount } from "@/components/ui";
import { useLedgerRules } from "@/data/LedgerProvider";
import { annualTotals, dueDate, firstMonth, FREE_RULES, spendingByCategory, type LedgerRule } from "@/lib/ledger-rules";
import { catsFor, txnAmountError } from "@/lib/txn-parse";
import type { Txn, TxnType } from "@/types";
import styles from "./LedgerTools.module.css";

const panels = ["반복 거래", "분류별 예산", "자동 분류", "저축 목표", "연간 분석"] as const;
type Panel = typeof panels[number];

export function LedgerTools({ rows }: { rows: readonly Txn[] }) {
  const { rules, today, pro, error, busy, run } = useLedgerRules();
  const [panel, setPanel] = useState<Panel>();
  const month = today.slice(0, 7);
  const spent = useMemo(() => spendingByCategory(rows, month), [rows, month]);
  const budgets = rules.filter((r) => r.kind === "budget");
  const active = pro ? budgets : budgets.slice(0, FREE_RULES);
  const over = active.filter((r) => (spent.get(r.category) ?? 0) > r.amount);
  return (
    <section className={styles.tools} aria-label="거래 관리">
      <div className={styles.tabs}>
        {panels.map((name) => (
          <button type="button" key={name} aria-expanded={panel === name}
            onClick={() => setPanel(panel === name ? undefined : name)}>
            {name}{name === "연간 분석" && !pro && <small>Pro</small>}
          </button>
        ))}
      </div>
      {over.length > 0 && <p role="status" className={styles.alert}>
        이번 달 예산 초과 · {over.map((r) => r.category + " " + formatAmount(spent.get(r.category)! - r.amount)).join(" · ")}
      </p>}
      {error && <div role="alert" className={styles.alert}>{error} <Button size="sm" disabled={busy} onClick={() => void run()}>다시 확인</Button></div>}
      {panel === "연간 분석" && (pro ? <Annual rows={rows} today={today} /> :
        <p className={styles.note}>Pro에서는 한 해의 월별 수입·지출과 연간 수지를 비교할 수 있어요.</p>)}
      {panel === "자동 분류" && <CategoryPanel />}
      {panel === "저축 목표" && <SavingsPanel />}
      <PaymentSuggestions rows={rows} />
      {(panel === "분류별 예산" || panel === "반복 거래") && <RulePanel rows={rows} key={panel} budget={panel === "분류별 예산"}
        rules={panel === "분류별 예산" ? budgets : rules.filter((r) => r.kind !== "budget")} spent={spent} />}
    </section>
  );
}

function RulePanel({ budget, rules, spent, rows }: { rows: readonly Txn[]; budget: boolean; rules: LedgerRule[]; spent: Map<string, number> }) {
  const { busy, run, pro, today } = useLedgerRules();
  const [type, setType] = useState<TxnType>("out");
  const [label, setLabel] = useState("");
  const [category, setCategory] = useState("식비");
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState(Number(today.slice(8)));
  const [editing, setEditing] = useState<string>();
  const [confirm, setConfirm] = useState<string>();
  const [invalid, setInvalid] = useState("");
  const categories = useMemo(() => {
    const names = new Set(catsFor(type));
    for (const row of rows) {
      if (row.type === type && row.cat?.trim() && row.cat.length <= 80) names.add(row.cat);
    }
    names.add(category);
    return Array.from(names);
  }, [rows, type, category]);
  const full = !pro && rules.length >= FREE_RULES;
  const start = firstMonth(today, day);
  const title = budget ? "분류별 예산" : "반복 거래";
  const clear = () => { setEditing(undefined); setAmount(""); setLabel(""); setInvalid(""); };
  return (
    <div className={styles.panel}>
      <strong>{title} · {rules.length}{!pro && " / " + FREE_RULES}개</strong>
      <p className={styles.hint}>{budget ? "매달 같은 금액을 적용하고, 이번 달 지출이 넘으면 이곳에 알려드려요." :
        "대시보드에 접속할 때 지난 날짜까지 자동 기록해요. 해당 일이 없는 달은 말일로 맞춰요."}</p>
      {rules.map((r, i) => {
        const used = spent.get(r.category) ?? 0;
        const inactive = !pro && i >= FREE_RULES;
        return (
          <div key={r.id} className={styles.row}>
            <div className={styles.info}>
              <b>{r.label} · {formatAmount(r.amount, { type: budget ? undefined : r.kind === "in" ? "in" : "out" })}</b>
              {inactive ? <span>무료 한도 초과로 중지됨</span> : budget ? <>
                <progress aria-label={r.category + " 예산 사용률"} value={Math.min(used, r.amount)} max={r.amount} />
                <span>{formatAmount(used)} 사용 · {formatAmount(Math.abs(r.amount - used))} {used > r.amount ? "초과" : "남음"}</span>
              </> : <span>{r.category} · 매월 {r.billing_day}일 · 다음 {dueDate(r.next_month, r.billing_day)}</span>}
            </div>
            {confirm === r.id ? <>
              <span>기존 거래는 유지됩니다.</span>
              <Button size="sm" disabled={busy} onClick={() => setConfirm(undefined)}>취소</Button>
              <Button size="sm" variant="danger" disabled={busy} onClick={async () => {
                if (await run({ id: r.id })) { setConfirm(undefined); clear(); }
              }}>삭제 확정</Button>
            </> : <>
              <Button size="sm" disabled={busy || inactive} onClick={() => {
                setEditing(r.id); setAmount(String(r.amount)); setInvalid(""); setConfirm(undefined);
              }}>금액 수정</Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => setConfirm(r.id)}>삭제</Button>
            </>}
          </div>
        );
      })}
      {full && !editing ? <p className={styles.hint}>무료 한도에 도달했어요. Pro에서는 개수 제한 없이 등록할 수 있어요.</p> :
        <form className={styles.form} onSubmit={async (event) => {
          event.preventDefault();
          const message = txnAmountError(Number(amount));
          if (message) { setInvalid(message); return; }
          if (!editing && !budget && !label.trim()) { setInvalid("거래명을 적어 주세요."); return; }
          if (await run(editing ? { id: editing, amount: Number(amount) } : { add: {
            kind: budget ? "budget" : type, label: budget ? category : label.trim(), category,
            amount: Number(amount), billing_day: budget ? 1 : day, next_month: start,
          } })) clear();
        }}>
          {!editing && !budget && <>
            <Field label="입출금"><select value={type} onChange={(e) => {
              const next = e.target.value as TxnType;
              setType(next); setCategory(catsFor(next)[0]);
            }}><option value="out">지출</option><option value="in">수입</option></select></Field>
            <Field label="거래명"><input maxLength={80} placeholder="예: 월세" value={label} onChange={(e) => setLabel(e.target.value)} /></Field>
            <Field label="매월 기록일"><select value={day} onChange={(e) => setDay(Number(e.target.value))}>
              {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}일</option>)}
            </select></Field>
          </>}
          {!editing && <Field label="거래 분류"><select value={category} onChange={(e) => setCategory(e.target.value)}>
            {categories.map((cat) => <option key={cat}>{cat}</option>)}
          </select></Field>}
          <Field label={editing ? rules.find((r) => r.id === editing)?.label + " 새 금액" : "금액"} trailing="원">
            <input inputMode="numeric" placeholder="0" value={amount ? Number(amount).toLocaleString("ko-KR") : ""}
              onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 13))} />
          </Field>
          {!editing && !budget && <span className={styles.hint}>첫 기록 {dueDate(start, day)}</span>}
          {invalid && <span role="alert" className={styles.alert}>{invalid}</span>}
          {editing && <Button disabled={busy} onClick={clear}>취소</Button>}
          <Button type="submit" disabled={busy} variant="primary">{editing ? "금액 저장" : budget ? "예산 추가" : "반복 등록"}</Button>
        </form>}
    </div>
  );
}

function Annual({ rows, today }: { rows: readonly Txn[]; today: string }) {
  const current = Number(today.slice(0, 4));
  const [year, setYear] = useState(current);
  const report = useMemo(() => annualTotals(rows, year, today), [rows, year, today]);
  const max = Math.max(1, ...report.months.map((m) => m.expense));
  const shown = report.months.slice(0, year === current ? Number(today.slice(5, 7)) : 12);
  return (
    <div className={styles.panel}>
      <div className={styles.row}>
        <Button size="sm" disabled={year <= 1} onClick={() => setYear(year - 1)}>이전 해</Button>
        <strong>{year}년 수지 {formatAmount(report.net)}</strong>
        <Button size="sm" disabled={year >= current} onClick={() => setYear(year + 1)}>다음 해</Button>
      </div>
      <p className={styles.hint}>수입 {formatAmount(report.income)} · 지출 {formatAmount(report.expense)}</p>
      <table className={styles.table} aria-label="월별 수입과 지출">
        <thead><tr><th>월</th><th>수입</th><th>지출</th></tr></thead>
        <tbody>{shown.map((m, i) => <tr key={i}>
          <th scope="row">{i + 1}월</th><td>{formatAmount(m.income)}</td>
          <td>{formatAmount(m.expense)}<progress aria-label={i + 1 + "월 지출"} max={max} value={m.expense} /></td>
        </tr>)}</tbody>
      </table>
    </div>
  );
}
