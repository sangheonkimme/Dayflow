import { useState, useMemo } from "react";
import { Icon } from "@/components/Icon";
import { Button, PageHeader, Segmented } from "@/components/ui";
import { PartnerLinks } from "@/components/PartnerLinks";
import { formatWon } from "@/lib/format";
import styles from "./SalaryCalcPage.module.css";

// ============================================================
// SALARY CALCULATOR PAGE — 연봉 계산기
// ============================================================
// 2025년 기준 4대보험 공제율 + 간이세액표 적용. 로직은
// worklife-dashboard 의 salaryCalculator 와 동기화 (2026-05-09).

// 2025년 기준 공제율
const RATES = {
  NATIONAL_PENSION: 0.045,
  HEALTH_INSURANCE: 0.03545,
  LONG_TERM_CARE_RATE: 0.1295, // 건강보험료의 12.95%
  EMPLOYMENT_INSURANCE: 0.009,
  LOCAL_INCOME_TAX_RATE: 0.1,
  SMALL_COMPANY_TAX_REDUCTION: 0.9,
};

// 국민연금 상한 (2025년: 월 590만원)
const NATIONAL_PENSION_MAX = 5900000;
// 건강보험 상한 (실무상 거의 적용 안 됨 — 안전 가드)
const HEALTH_INSURANCE_MAX = 100000000;

function calcSalary({
  grossYearly,
  severanceIncluded,
  nonTaxYearly,
  dependents,
  kids8to20,
  smeReduction,
}: {
  grossYearly: number;
  severanceIncluded: boolean;
  nonTaxYearly: number;
  dependents: number;
  kids8to20: number;
  smeReduction: boolean;
}) {
  // 1. 퇴직금 포함이면 연봉의 1/13 으로 분리 (Dayflow 고유 기능 유지)
  const baseYearly = severanceIncluded
    ? Math.floor((grossYearly * 12) / 13)
    : grossYearly;
  const monthlyGross = Math.max(0, Math.floor(baseYearly / 12));
  const monthlyNonTax = Math.max(0, Math.floor(nonTaxYearly / 12));
  const taxableMonthly = Math.max(0, monthlyGross - monthlyNonTax);

  // 2. 4대 보험 (상한 적용)
  const npBase = Math.min(taxableMonthly, NATIONAL_PENSION_MAX);
  const hiBase = Math.min(taxableMonthly, HEALTH_INSURANCE_MAX);
  const np = Math.floor(npBase * RATES.NATIONAL_PENSION);
  const hi = Math.floor(hiBase * RATES.HEALTH_INSURANCE);
  const ltc = Math.floor(hi * RATES.LONG_TERM_CARE_RATE);
  const ei = Math.floor(taxableMonthly * RATES.EMPLOYMENT_INSURANCE);
  const insurance = np + hi + ltc + ei;

  // 3. 간이세액표 — 4대보험 공제 후 금액 기준 (2025년)
  const afterInsurance = taxableMonthly - insurance;
  let baseIncomeTax = 0;
  if (afterInsurance > 0) {
    if (afterInsurance <= 1060000) {
      baseIncomeTax = afterInsurance * 0.04;
    } else if (afterInsurance <= 2220000) {
      baseIncomeTax = 42400 + (afterInsurance - 1060000) * 0.05;
    } else if (afterInsurance <= 4220000) {
      baseIncomeTax = 100400 + (afterInsurance - 2220000) * 0.07;
    } else if (afterInsurance <= 6220000) {
      baseIncomeTax = 240400 + (afterInsurance - 4220000) * 0.1;
    } else if (afterInsurance <= 10000000) {
      baseIncomeTax = 440400 + (afterInsurance - 6220000) * 0.15;
    } else if (afterInsurance <= 15000000) {
      baseIncomeTax = 1007400 + (afterInsurance - 10000000) * 0.2;
    } else {
      baseIncomeTax = 2007400 + (afterInsurance - 15000000) * 0.25;
    }
  }
  // 부양가족(본인 제외) + 자녀 공제 — 1인당 12,500원
  const depDeduct =
    Math.max(0, dependents - 1) * 12500 + Math.max(0, kids8to20) * 12500;
  let incomeTax = Math.max(0, Math.floor(baseIncomeTax - depDeduct));

  // 4. 중소기업 취업자 소득세 감면 (90%)
  if (smeReduction) {
    const reduction = Math.floor(incomeTax * RATES.SMALL_COMPANY_TAX_REDUCTION);
    incomeTax = incomeTax - reduction;
  }

  // 5. 지방소득세 — 감면 후 소득세의 10%
  const localTax = Math.floor(incomeTax * RATES.LOCAL_INCOME_TAX_RATE);

  const totalDeduct = insurance + incomeTax + localTax;
  const net = monthlyGross - totalDeduct;

  return {
    monthlyGross,
    monthlyNonTax,
    taxableMonthly,
    np,
    hi,
    ltc,
    ei,
    insurance,
    baseIncomeTax: Math.floor(baseIncomeTax),
    incomeTax,
    localTax,
    totalDeduct,
    net,
  };
}

const won = (n: number) => formatWon(Math.max(0, n));

type Mode = "yearly" | "monthly";
type Severance = "separate" | "included";

const MODE_OPTIONS = [
  { value: "yearly", label: "연봉" },
  { value: "monthly", label: "월급" },
] as const;
const SEVERANCE_OPTIONS = [
  { value: "separate", label: "별도" },
  { value: "included", label: "포함" },
] as const;

const DEFAULT_YEARLY = 50_000_000;
const DEFAULT_NONTAX_YEARLY = 2_400_000;

function NumStepper({
  value,
  onChange,
  label,
  suffix = "명",
  min = 0,
}: {
  value: number;
  onChange: (next: number) => void;
  /** 화면 낭독기용 항목 이름 (예: "부양가족수") */
  label: string;
  suffix?: string;
  min?: number;
}) {
  return (
    <div className={styles.numStepper}>
      <button
        onClick={() => onChange(Math.max(min, value - 1))}
        type="button"
        aria-label={`${label} 줄이기`}
        disabled={value <= min}
      >
        −
      </button>
      <span aria-live="polite">
        {value}
        {suffix}
      </span>
      <button onClick={() => onChange(value + 1)} type="button" aria-label={`${label} 늘리기`}>
        +
      </button>
    </div>
  );
}

/** "1,234,000" 같은 입력에서 숫자만 */
function parseWon(text: string): number {
  const v = parseInt(text.replace(/[^0-9]/g, ""), 10);
  return isNaN(v) ? 0 : v;
}

function SalaryCalcPage() {
  const [mode, setMode] = useState<Mode>("yearly");
  const [amount, setAmount] = useState(DEFAULT_YEARLY);
  const [severance, setSeverance] = useState<Severance>("separate");
  const [nonTax, setNonTax] = useState(DEFAULT_NONTAX_YEARLY);
  const [dependents, setDependents] = useState(1);
  const [kids, setKids] = useState(0);
  const [sme, setSme] = useState(false);

  const grossYearly = mode === "yearly" ? amount : amount * 12;

  const r = useMemo(
    () =>
      calcSalary({
        grossYearly,
        severanceIncluded: severance === "included",
        nonTaxYearly: nonTax,
        dependents,
        kids8to20: kids,
        smeReduction: sme,
      }),
    [grossYearly, severance, nonTax, dependents, kids, sme],
  );

  // 연봉 ↔ 월급을 바꾸면 적어 둔 금액도 같은 급여로 환산한다
  // (그대로 두면 연봉 5천만 원이 월급 5천만 원으로 바뀌어 버린다)
  const changeMode = (next: Mode) => {
    if (next === mode) return;
    setAmount((a) => (next === "monthly" ? Math.round(a / 12) : a * 12));
    setMode(next);
  };

  const reset = () => {
    setAmount(DEFAULT_YEARLY);
    setSeverance("separate");
    setNonTax(DEFAULT_NONTAX_YEARLY);
    setDependents(1);
    setKids(0);
    setSme(false);
    setMode("yearly");
  };

  return (
    <div data-screen-label="05 연봉 계산기">
      <PageHeader
        className={styles.head}
        title="연봉 계산기"
        sub="2025년 요율 기준 4대 보험 · 소득세를 자동으로 계산해요"
        actions={
          <Button onClick={reset}>
            <Icon name="reset" size={16} />
            초기화
          </Button>
        }
      />

      <div className={styles.salaryLayout}>
        {/* ==== LEFT: INPUT ==== */}
        <div className={styles.salaryCol}>
          <section className={styles.salaryCard} aria-labelledby="salary-input-title">
            <h2 id="salary-input-title" className={styles.cardTitle}>
              급여 정보 입력
            </h2>

            <div className={styles.salaryField}>
              <span className={styles.fieldCap} id="salary-mode-label">
                연봉/월급 선택
              </span>
              <Segmented
                aria-labelledby="salary-mode-label"
                block
                value={mode}
                onChange={changeMode}
                options={MODE_OPTIONS}
              />
            </div>

            <div className={styles.salaryField}>
              <label htmlFor="salary-amount">{mode === "yearly" ? "연봉" : "월급"}</label>
              <div className={styles.salaryInputWrap}>
                <input
                  id="salary-amount"
                  type="text"
                  inputMode="numeric"
                  value={amount.toLocaleString("ko-KR")}
                  onChange={(e) => setAmount(parseWon(e.target.value))}
                />
                <span className={styles.salarySuffix}>원</span>
              </div>
            </div>
          </section>

          <section className={styles.salaryCard} aria-labelledby="salary-options-title">
            <h2 id="salary-options-title" className={styles.cardTitle}>
              추가 옵션
            </h2>

            <div className={styles.salaryField}>
              <span className={styles.fieldCap} id="salary-severance-label">
                퇴직금
              </span>
              <Segmented
                aria-labelledby="salary-severance-label"
                block
                value={severance}
                onChange={setSeverance}
                options={SEVERANCE_OPTIONS}
              />
            </div>

            <div className={styles.salaryField}>
              <label htmlFor="salary-nontax">비과세액 (연간 총액)</label>
              <div className={styles.salaryInputWrap}>
                <input
                  id="salary-nontax"
                  type="text"
                  inputMode="numeric"
                  aria-describedby="salary-nontax-hint"
                  value={nonTax.toLocaleString("ko-KR")}
                  onChange={(e) => setNonTax(parseWon(e.target.value))}
                />
                <span className={styles.salarySuffix}>원</span>
              </div>
              <small id="salary-nontax-hint" className={styles.salaryHint}>
                월 {Math.floor(nonTax / 12).toLocaleString("ko-KR")}원
              </small>
            </div>

            <div className={styles.salaryField}>
              <span className={styles.fieldCap}>부양가족수 (본인 포함)</span>
              <NumStepper label="부양가족수" value={dependents} onChange={setDependents} min={1} />
            </div>

            <div className={styles.salaryField}>
              <span className={styles.fieldCap}>8세 이상 20세 이하 자녀수</span>
              <NumStepper label="자녀수" value={kids} onChange={setKids} />
            </div>

            <label className={styles.salaryCheck}>
              <input
                type="checkbox"
                checked={sme}
                onChange={(e) => setSme(e.target.checked)}
              />
              <span>중소기업 취업자 소득세 감면</span>
            </label>
          </section>
        </div>

        {/* ==== RIGHT: PAYSLIP ==== */}
        <div className={styles.salaryCol}>
          <section className={styles.salaryCard} aria-labelledby="salary-payslip-title">
            <h2 id="salary-payslip-title" className={styles.cardTitle}>
              급여명세서
            </h2>

            <div className={styles.payslipGross}>
              <div className={styles.pgLabel}>
                <small>지급내역</small>
                <b>월 급여</b>
              </div>
              <div className={styles.pgAmount}>
                {won(r.monthlyGross)} <span>원</span>
              </div>
            </div>

            <h3 className={styles.payslipSectionTitle}>공제내역</h3>

            <dl className={styles.payslipGroup}>
              <div className={`${styles.pgRow} ${styles.pgRowHead}`}>
                <dt>4대 보험</dt>
                <dd>{won(r.insurance)} 원</dd>
              </div>
              <div className={`${styles.pgRow} ${styles.sub}`}>
                <dt>국민연금 (4.5%)</dt>
                <dd>{won(r.np)} 원</dd>
              </div>
              <div className={`${styles.pgRow} ${styles.sub}`}>
                <dt>건강보험 (3.545%)</dt>
                <dd>{won(r.hi)} 원</dd>
              </div>
              <div className={`${styles.pgRow} ${styles.sub}`}>
                <dt>장기요양보험료 (건강보험료의 12.95%)</dt>
                <dd>{won(r.ltc)} 원</dd>
              </div>
              <div className={`${styles.pgRow} ${styles.sub}`}>
                <dt>고용보험 (0.9%)</dt>
                <dd>{won(r.ei)} 원</dd>
              </div>
            </dl>

            <dl className={styles.payslipGroup}>
              <div className={`${styles.pgRow} ${styles.pgRowHead}`}>
                <dt>소득세</dt>
                <dd>{won(r.incomeTax + r.localTax)} 원</dd>
              </div>
              <div className={`${styles.pgRow} ${styles.sub}`}>
                <dt>간이세액 (공제 전)</dt>
                <dd>{won(r.baseIncomeTax)} 원</dd>
              </div>
              <div className={`${styles.pgRow} ${styles.sub}`}>
                <dt>소득세 (가족·감면 반영)</dt>
                <dd>{won(r.incomeTax)} 원</dd>
              </div>
              <div className={`${styles.pgRow} ${styles.sub}`}>
                <dt>지방소득세 (10%)</dt>
                <dd>{won(r.localTax)} 원</dd>
              </div>
            </dl>

            <div className={styles.payslipTotal}>
              <span>공제총액</span>
              <b>{won(r.totalDeduct)} 원</b>
            </div>

            <div className={styles.payslipNote}>
              <p>실제 공제액은 회사 및 개인 상황에 따라 다를 수 있어요.</p>
              <p>4대 보험은 2025년 요율, 소득세는 간이세액표를 단순화한 추정치예요.</p>
            </div>

            <div className={styles.payslipNet}>
              <span>실지급액</span>
              <b>
                {won(r.net)} <span>원</span>
              </b>
            </div>
          </section>
        </div>
      </div>

      {/* ===== 제휴 링크 — 실지급액 확인 후 절세·신용 관리 동선 ===== */}
      <PartnerLinks
        surface="salary"
        title="실수령액, 여기서 더 챙겨보세요"
        className={styles.salaryPartners}
      />
    </div>
  );
}

export { SalaryCalcPage };
