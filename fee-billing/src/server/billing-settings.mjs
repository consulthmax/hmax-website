function validIsoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? value : null;
}

export function resolveBillingSettings(records) {
  if (!Array.isArray(records)) return null;
  const values = new Map(records.map((record) => [record?.settingKey, record?.settingValue]));
  const feeValue = values.get("DEFAULT_MONTHLY_FEE");
  const baseFeeValue = values.get("BASE_MONTHLY_FEE");
  const dateValue = values.get("DEFAULT_FEE_EFFECTIVE_FROM");
  const currencyValue = values.get("CURRENCY");
  const amount = typeof feeValue?.amount === "number" ? feeValue.amount : Number(feeValue?.amount);
  const baseAmount = baseFeeValue?.amount === undefined ? 500 : (typeof baseFeeValue.amount === "number" ? baseFeeValue.amount : Number(baseFeeValue.amount));
  const effectiveFrom = validIsoDate(dateValue?.date);
  const currency = typeof currencyValue?.currency === "string" ? currencyValue.currency.trim().toUpperCase() : "INR";
  if (!Number.isFinite(amount) || amount < 0 || amount > 100000 || !Number.isFinite(baseAmount) || baseAmount < 0 || baseAmount > 100000 || !effectiveFrom || !/^[A-Z]{3}$/.test(currency)) return null;
  return { defaultMonthlyFee: amount, baseMonthlyFee: baseAmount, effectiveFrom, currency };
}
