import { useState, useMemo } from "react";
import { PartnerLinks } from "@/components/PartnerLinks";
import { Badge, Button, Card, EmptyState, Field, IconButton, PageHeader, Segmented } from "@/components/ui";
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

/** 숫자 직접 입력과 한 단계씩 조절하는 버튼 */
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
    <Field
      label={label}
      hint={hint}
      leading={
        <IconButton
          size="sm"
          variant="ghost"
          aria-label={`${label} 1${unit} 줄이기`}
          disabled={value <= min}
          onClick={() => onChange(clamp(value - 1))}
        >
          −
        </IconButton>
      }
      trailing={
        <IconButton
          size="sm"
          variant="ghost"
          aria-label={`${label} 1${unit} 늘리기`}
          disabled={max != null && value >= max}
          onClick={() => onChange(clamp(value + 1))}
        >
          +
        </IconButton>
      }
    >
      <input
        className={styles.stepInput}
        id={id}
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(clamp(parseInt(e.target.value, 10) || 0))}
      />
    </Field>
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
    <div className={styles.page} data-screen-label="06 대출 이자 계산기">
      <PageHeader
        title="대출 이자 계산기"
        sub="월 납입금과 총 이자를 비교하고, 거치기간이 있으면 얼마나 달라지는지 볼 수 있어요"
      />

      {/* ===== 대출 조건 ===== */}
      <Card as="section" aria-label="대출 조건" heading="대출 조건">
        <div className={styles.loanGrid2}>
          <Field label="대출 금액" trailing="원">
            <WonInput id="loan-principal" value={principal} onChange={setPrincipal} />
          </Field>
          <Field label="연이자율" trailing="%">
            <input
              id="loan-rate"
              type="number"
              step="0.1"
              min="0"
              max="30"
              value={rate}
              onChange={(e) => setRate(Math.min(30, Math.max(0, e.target.valueAsNumber || 0)))}
            />
          </Field>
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
      </Card>

      {/* ===== 상환 요약 ===== */}
      <Card as="section" aria-label="상환 요약" heading="상환 요약">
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
          <Badge>연이율 {rate}%</Badge>
          <Badge>총 {totalMonths}개월</Badge>
          {grace > 0 && totalMonths > 0 && (
            <Badge>
              거치 {Math.min(grace, maxGrace(totalMonths))}개월
            </Badge>
          )}
        </div>
        <p className={styles.loanDisclaimer}>
          실제 금융기관 조건과 다를 수 있으니 참고용으로만 봐 주세요.
        </p>
      </Card>

      {/* ===== 제휴 링크 — 총 이자 확인 직후가 금리 비교 의향이 가장 높은 시점 ===== */}
      <PartnerLinks
        surface="loan"
        title="이자 줄이는 법, 여기서 비교해보세요"
      />

      {/* ===== 월별 상환 일정 ===== */}
      <Card as="section" aria-label="월별 상환 일정" heading="월별 상환 일정">
        <div className={styles.loanScheduleHead}>
          <small className={styles.loanHint}>
            금액은 원 단위로 반올림했고, 남은 끝전은 마지막 회차에서 정리해요.
          </small>
          {hasMoreRows && (
            <Button size="sm" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll}>
              {showAll
                ? `처음 ${PREVIEW_ROWS}개월만 보기`
                : `총 ${r.schedule.length}개월 모두 보기`}
            </Button>
          )}
        </div>

        {r.schedule.length === 0 ? (
          <EmptyState compact role="status" title="대출 금액과 기간을 입력하면 회차별 일정이 보여요." />
        ) : (
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- 좁은 화면에서 키보드로 상환표를 가로 스크롤한다.
          <div className={styles.loanTableWrap} role="region" aria-label="회차별 납입 내역" tabIndex={0}>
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
      </Card>
    </div>
  );
}

export { LoanCalcPage };
