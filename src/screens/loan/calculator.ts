export type LoanType = "equal-payment" | "equal-principal" | "balloon";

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

/** 거치기간은 최소 1회차는 원금을 갚도록 전체 기간 − 1 까지만 인정한다 */
export const maxGrace = (months: number) => Math.max(0, months - 1);

export function calcLoan({ principal, annualRate, months, graceMonths, type }: LoanInput) {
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
        ? Math.round((balance * r) / -Math.expm1(-payMonths * Math.log1p(r)))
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
  const fixedPay = type === "balloon" ? schedule[0].interest : schedule[g].pay;

  return { schedule, totalInterest, totalPay, monthlyAvg, firstPay, fixedPay };
}
