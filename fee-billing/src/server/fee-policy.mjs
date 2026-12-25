const MONTH_RE = /^20\d{2}-(0[1-9]|1[0-2])$/;

function isCompetitionBatch(value) {
  return /\bcompetition\b/i.test(String(value ?? ""));
}

function isHigherClass(value) {
  const text = String(value ?? "").trim().toLowerCase();
  return /\b(?:class\s*)?(?:8|9|10|viii|ix|x)\b/.test(text);
}

export function currentIndiaBillingMonth(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit" }).formatToParts(now);
  return `${parts.find((part) => part.type === "year").value}-${parts.find((part) => part.type === "month").value}`;
}

export function resolveStudentMonthlyFee(student, billingMonth, policy) {
  if (!MONTH_RE.test(billingMonth) || !policy || !MONTH_RE.test(policy.effectiveFrom?.slice(0, 7) ?? "")) return null;
  const higherClassMonthlyFee = policy.higherClassMonthlyFee ?? policy.defaultMonthlyFee;
  const storedFee = Number(student?.monthlyFee);
  if (!Number.isFinite(storedFee) || storedFee < 0 || storedFee > 100000
    || !Number.isFinite(policy.baseMonthlyFee) || policy.baseMonthlyFee < 0 || policy.baseMonthlyFee > 100000
    || !Number.isFinite(higherClassMonthlyFee) || higherClassMonthlyFee < 0 || higherClassMonthlyFee > 100000) return null;
  if (billingMonth < policy.effectiveFrom.slice(0, 7)) return storedFee;
  if (isCompetitionBatch(student?.batchName)) return policy.baseMonthlyFee;
  return isHigherClass(student?.className) ? higherClassMonthlyFee : policy.baseMonthlyFee;
}

export function defaultStudentMonthlyFee(student, policy) {
  if (!policy) return null;
  const higherClassMonthlyFee = policy.higherClassMonthlyFee ?? policy.defaultMonthlyFee;
  if (!Number.isFinite(policy.baseMonthlyFee) || !Number.isFinite(higherClassMonthlyFee)) return null;
  if (isCompetitionBatch(student?.batchName)) return policy.baseMonthlyFee;
  return isHigherClass(student?.className) ? higherClassMonthlyFee : policy.baseMonthlyFee;
}
