import { useState, useMemo } from "react";
import { PartnerLinks } from "@/components/PartnerLinks";
import { Button, PageHeader, Segmented } from "@/components/ui";
import { WonInput } from "@/components/WonInput";
import { calcLoan, maxGrace, type LoanType } from "./calculator";
import styles from "./LoanSearch.module.css";

// ============================================================
// LOAN CALCULATOR — 대출 이자 계산기
// 원리금균등 / 원금균등 / 만기일시
// ============================================================

const LOAN_TYPE_OPTIONS = [
  { value: "equal-payment", label: "원리금균등" },
  { value: "equal-principal", label: "원금균등" },
  { value: "balloon", label: "만기일시(이자만)" },
] as const;

/** 표에 처음 보여 줄 회차 수 */
const PREVIEW_ROWS = 8;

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
              <WonInput id="loan-principal" value={principal} onChange={setPrincipal} />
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
                onChange={(e) => setRate(Math.min(30, Math.max(0, e.target.valueAsNumber || 0)))}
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
