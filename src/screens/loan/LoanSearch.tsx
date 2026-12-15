import { useState, useMemo } from "react";
import { PartnerLinks } from "@/components/PartnerLinks";
import { Button, PageHeader, Segmented } from "@/components/ui";
import styles from "./LoanSearch.module.css";

// ============================================================
// LOAN CALCULATOR — 대출 이자 계산기
// 원리금균등 / 원금균등 / 만기일시
// ============================================================

type LoanType = "equal-payment" | "equal-principal" | "balloon";

const LOAN_TYPE_OPTIONS = [
  { value: "equal-payment", label: "원리금균등" },
  { value: "equal-principal", label: "원금균등" },
  { value: "balloon", label: "만기일시(이자만)" },
] as const;

interface ScheduleRow {
  no: number;
  pay: number;
  principalPart: number;
  interest: number;
  balance: number;
}

interface LoanInput {
  principal: number;
  annualRate: number;
  months: number;
  /** 이자만 내는 기간. 전체 기간보다 짧아야 원금을 갚을 회차가 남는다 */
  graceMonths: number;
  type: LoanType;
}

/** 표에 처음 보여 줄 회차 수 */
const PREVIEW_ROWS = 8;

/** 거치기간은 최소 1회차는 원금을 갚도록 전체 기간 − 1 까지만 인정한다 */
const maxGrace = (months: number) => Math.max(0, months - 1);

function calcLoan({ principal, annualRate, months, graceMonths, type }: LoanInput) {
  const r = annualRate / 100 / 12;
  const n = months;
  const g = Math.min(graceMonths, maxGrace(n));
  const payMonths = n - g;
  const schedule: ScheduleRow[] = [];

  if (principal <= 0 || n <= 0) {
    return {
      schedule,
      totalInterest: 0,
      totalPay: 0,
      monthlyAvg: 0,
      firstPay: 0,
      fixedPay: 0,
    };
  }

  // 거치기간: 이자만 납부
  let balance = principal;
  for (let i = 1; i <= g; i++) {
    const interest = Math.round(balance * r);
    schedule.push({
      no: i,
      pay: interest,
      principalPart: 0,
      interest,
      balance,
    });
  }

  if (type === "equal-payment") {
    // 원리금균등: 매달 동일 납입금 (반올림 오차는 마지막 회차에서 정리)
    const pay =
      r > 0
        ? Math.round(
            (balance * r * Math.pow(1 + r, payMonths)) / (Math.pow(1 + r, payMonths) - 1),
          )
        : Math.round(balance / payMonths);
    for (let i = 1; i <= payMonths; i++) {
      const interest = Math.round(balance * r);
      const isLast = i === payMonths;
      const principalPart = isLast ? balance : Math.min(balance, pay - interest);
      balance -= principalPart;
      schedule.push({ no: g + i, pay: principalPart + interest, principalPart, interest, balance });
    }
  } else if (type === "equal-principal") {
    // 원금균등: 매달 원금 동일 (마지막 회차에 남은 원금 정리)
    const even = Math.round(balance / payMonths);
    for (let i = 1; i <= payMonths; i++) {
      const interest = Math.round(balance * r);
      const isLast = i === payMonths;
      const principalPart = isLast ? balance : Math.min(balance, even);
      balance -= principalPart;
      schedule.push({ no: g + i, pay: principalPart + interest, principalPart, interest, balance });
    }
  } else {
    // 만기일시: 이자만 매달, 만기에 원금
    for (let i = 1; i <= payMonths; i++) {
      const interest = Math.round(balance * r);
      const isLast = i === payMonths;
      const principalPart = isLast ? balance : 0;
      const newBalance = isLast ? 0 : balance;
      schedule.push({
        no: g + i,
        pay: interest + principalPart,
        principalPart,
        interest,
        balance: newBalance,
      });
      balance = newBalance;
    }
  }

  const totalInterest = schedule.reduce((s, x) => s + x.interest, 0);
  const totalPay = schedule.reduce((s, x) => s + x.pay, 0);
  const monthlyAvg = Math.round(totalPay / n);
  const firstPay = schedule[0]?.pay || 0;
  const fixedPay = schedule[g]?.pay || firstPay;

  return { schedule, totalInterest, totalPay, monthlyAvg, firstPay, fixedPay };
}

const won = (n: number) => Math.max(0, Math.floor(n)).toLocaleString("ko-KR") + "원";

/** 숫자 입력 + 위/아래 버튼 한 칸 */
function StepInput({
  id,
  label,
  unit,
  value,
  onChange,
  min = 0,
  max,
  hint,
}: {
  id: string;
  label: string;
  /** 버튼 이름에 붙는 단위 (예: "년") */
  unit: string;
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  hint?: string;
}) {
  const clamp = (v: number) => Math.max(min, max != null ? Math.min(max, v) : v);
  return (
    <div className={styles.loanField}>
      <label htmlFor={id}>{label}</label>
      <div className={styles.loanInputWrap}>
        <input
          id={id}
          type="number"
          min={min}
          max={max}
          value={value}
          aria-describedby={hint ? `${id}-hint` : undefined}
          onChange={(e) => onChange(clamp(parseInt(e.target.value, 10) || 0))}
        />
        <div className={styles.loanSpinner}>
          <button
            type="button"
            aria-label={`${label} 1${unit} 늘리기`}
            disabled={max != null && value >= max}
            onClick={() => onChange(clamp(value + 1))}
          >
            ▲
          </button>
          <button
            type="button"
            aria-label={`${label} 1${unit} 줄이기`}
            disabled={value <= min}
            onClick={() => onChange(clamp(value - 1))}
          >
            ▼
          </button>
        </div>
      </div>
      {hint && (
        <small id={`${id}-hint`} className={styles.loanHint}>
          {hint}
        </small>
      )}
    </div>
  );
}

function LoanCalcPage() {
  const [principal, setPrincipal] = useState(100_000_000);
  const [rate, setRate] = useState(4.5);
  const [years, setYears] = useState(10);
  const [extraMonths, setExtraMonths] = useState(0);
  const [grace, setGrace] = useState(0);
  const [type, setType] = useState<LoanType>("equal-payment");
  const [showAll, setShowAll] = useState(false);

  const totalMonths = years * 12 + extraMonths;
  const graceCapped = grace > maxGrace(totalMonths);
  const r = useMemo(
    () =>
      calcLoan({
        principal,
        annualRate: rate,
        months: totalMonths,
        graceMonths: grace,
        type,
      }),
    [principal, rate, totalMonths, grace, type],
  );

  const hasMoreRows = r.schedule.length > PREVIEW_ROWS;
  const visibleRows = showAll ? r.schedule : r.schedule.slice(0, PREVIEW_ROWS);

  return (
    <div data-screen-label="06 대출 이자 계산기">
      <PageHeader
        className={styles.head}
        title="대출 이자 계산기"
        sub="월 납입금과 총 이자를 비교하고, 거치기간이 있으면 얼마나 달라지는지 볼 수 있어요"
      />

      {/* ===== 대출 조건 ===== */}
      <section className={styles.loanCard} aria-labelledby="loan-input-title">
        <h2 id="loan-input-title" className={styles.loanH3}>
          대출 조건
        </h2>

        <div className={styles.loanGrid2}>
          <div className={styles.loanField}>
            <label htmlFor="loan-principal">대출 금액</label>
            <div className={styles.loanInputWrap}>
              <input
                id="loan-principal"
                type="text"
                inputMode="numeric"
                value={principal.toLocaleString("ko-KR")}
                onChange={(e) => {
                  const v = parseInt(e.target.value.replace(/[^0-9]/g, ""), 10);
                  setPrincipal(isNaN(v) ? 0 : v);
                }}
              />
              <span className={styles.loanSuffix}>원</span>
            </div>
          </div>

          <div className={styles.loanField}>
            <label htmlFor="loan-rate">연이자율</label>
            <div className={styles.loanInputWrap}>
              <input
                id="loan-rate"
                type="number"
                step="0.1"
                min="0"
                max="30"
                value={rate}
                onChange={(e) => setRate(Math.max(0, parseFloat(e.target.value) || 0))}
              />
              <span className={styles.loanSuffix}>%</span>
            </div>
          </div>
        </div>

        <div className={styles.loanGrid3}>
          <StepInput
            id="loan-years"
            label="기간 (년)"
            unit="년"
            value={years}
            onChange={setYears}
            max={50}
          />
          <StepInput
            id="loan-extra-months"
            label="기간 (개월)"
            unit="개월"
            value={extraMonths}
            onChange={setExtraMonths}
            max={11}
          />
          <StepInput
            id="loan-grace"
            label="거치기간 (개월)"
            unit="개월"
            value={grace}
            onChange={setGrace}
            hint={
              graceCapped
                ? `거치기간은 전체 기간보다 짧아야 해요. ${maxGrace(totalMonths)}개월로 계산했어요.`
                : "거치기간 동안에는 이자만 내요"
            }
          />
        </div>

        <Segmented
          aria-label="상환 방식"
          block
          className={styles.loanTypeTabs}
          value={type}
          onChange={setType}
          options={LOAN_TYPE_OPTIONS}
        />
      </section>

      {/* ===== 상환 요약 ===== */}
      <section className={`${styles.loanCard} ${styles.loanCardGap}`} aria-labelledby="loan-summary-title">
        <h2 id="loan-summary-title" className={styles.loanH3}>
          상환 요약
        </h2>

        <div className={styles.loanSummaryGrid}>
          <div className={styles.loanStat}>
            <div className={styles.lsLbl}>월 납입금</div>
            <div className={styles.lsVal}>{won(r.fixedPay)}</div>
            <div className={styles.lsSub}>
              {type === "equal-principal"
                ? "원금 상환 첫 회 납입액"
                : type === "balloon"
                  ? "월 이자"
                  : "거치 종료 후 고정 납입액"}
            </div>
          </div>
          <div className={styles.loanStat}>
            <div className={styles.lsLbl}>총 이자</div>
            <div className={styles.lsVal}>{won(r.totalInterest)}</div>
            <div className={styles.lsSub}>전체 기간 동안 낼 이자 합계</div>
          </div>
          <div className={styles.loanStat}>
            <div className={styles.lsLbl}>총 상환액</div>
            <div className={styles.lsVal}>{won(r.totalPay)}</div>
            <div className={styles.lsSub}>원금 + 이자</div>
          </div>
          <div className={styles.loanStat}>
            <div className={styles.lsLbl}>월 평균 납입금</div>
            <div className={styles.lsVal}>{won(r.monthlyAvg)}</div>
            <div className={styles.lsSub}>총 상환액 ÷ 전체 개월 수</div>
          </div>
        </div>

        <div className={styles.loanChips}>
          <span className={styles.loanChip}>연이율 {rate}%</span>
          <span className={styles.loanChip}>총 {totalMonths}개월</span>
          {grace > 0 && totalMonths > 0 && (
            <span className={styles.loanChip}>
              거치 {Math.min(grace, maxGrace(totalMonths))}개월
            </span>
          )}
        </div>
        <p className={styles.loanDisclaimer}>
          실제 금융기관 조건과 다를 수 있으니 참고용으로만 봐 주세요.
        </p>
      </section>

      {/* ===== 제휴 링크 — 총 이자 확인 직후가 금리 비교 의향이 가장 높은 시점 ===== */}
      <PartnerLinks
        surface="loan"
        title="이자 줄이는 법, 여기서 비교해보세요"
        className={styles.loanPartners}
      />

      {/* ===== 월별 상환 일정 ===== */}
      <section className={`${styles.loanCard} ${styles.loanCardGap}`} aria-labelledby="loan-schedule-title">
        <div className={styles.loanScheduleHead}>
          <div>
            <h2 id="loan-schedule-title" className={styles.loanH3} style={{ marginBottom: 4 }}>
              월별 상환 일정
            </h2>
            <small className={styles.loanHint}>
              금액은 원 단위로 반올림했고, 남은 끝전은 마지막 회차에서 정리해요.
            </small>
          </div>
          {hasMoreRows && (
            <Button size="sm" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll}>
              {showAll
                ? `처음 ${PREVIEW_ROWS}개월만 보기`
                : `총 ${r.schedule.length}개월 모두 보기`}
            </Button>
          )}
        </div>

        {r.schedule.length === 0 ? (
          <p className={styles.loanEmpty}>대출 금액과 기간을 입력하면 회차별 일정이 보여요.</p>
        ) : (
          <div className={styles.loanTableWrap}>
            <table className={styles.loanTable}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: 60 }}>
                    회차
                  </th>
                  <th scope="col">납입금</th>
                  <th scope="col">원금</th>
                  <th scope="col">이자</th>
                  <th scope="col">잔액</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row) => (
                  <tr key={row.no}>
                    <td className={styles.loanNo}>{row.no}회</td>
                    <td className={styles.loanNum}>
                      <b>{won(row.pay)}</b>
                    </td>
                    <td className={styles.loanNum}>{won(row.principalPart)}</td>
                    <td className={`${styles.loanNum} ${styles.loanNumOrange}`}>
                      {won(row.interest)}
                    </td>
                    <td className={`${styles.loanNum} ${styles.loanNumMuted}`}>
                      {won(row.balance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export { LoanCalcPage };
