export type GoalInput = { name: string; target: number; saved: number; deadline: string };
export type SavingsGoal = GoalInput & { id: string };

export function savingsProgress({ target, saved, deadline }: GoalInput, today: string) {
  const remaining = Math.max(0, target - saved);
  const [year, month] = today.split("-").map(Number);
  const [endYear, endMonth] = deadline.split("-").map(Number);
  const months = deadline < today ? 0 : (endYear - year) * 12 + endMonth - month + 1;
  return {
    remaining, months,
    percent: Math.min(100, Math.floor(saved * 100 / target)),
    monthly: months ? Math.ceil(remaining / months) : null,
  };
}
