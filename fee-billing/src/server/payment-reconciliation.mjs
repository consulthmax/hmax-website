/** Compare payment register entries with their expected fee-ledger entry. */
function sameDay(left, right) {
  if (left == null || right == null) return false;
  const asDay = (value) => {
    const parsed = value instanceof Date ? value : new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
  };
  const a = asDay(left);
  const b = asDay(right);
  return a !== null && a === b;
}

export function reconcilePaymentRecords(payments, ledgerEntries) {
  const ledgerByReference = new Map();
  for (const entry of ledgerEntries) {
    if (typeof entry?.referenceCode !== "string") continue;
    const records = ledgerByReference.get(entry.referenceCode) ?? [];
    records.push(entry);
    ledgerByReference.set(entry.referenceCode, records);
  }

  const missingLedger = [];
  const mismatchedLedger = [];
  const duplicateLedger = [];
  for (const payment of payments) {
    const receiptNo = typeof payment?.receiptNo === "string" ? payment.receiptNo : "";
    if (!receiptNo) continue;
    const matching = ledgerByReference.get(receiptNo) ?? [];
    if (matching.length === 0) {
      missingLedger.push(receiptNo);
      continue;
    }
    if (matching.length > 1) duplicateLedger.push(receiptNo);
    if (matching.some((entry) => entry.entryType !== "PAYMENT"
      || Number(entry.credit) !== Number(payment.amount)
      || String(entry.studentCode) !== String(payment.studentCode)
      || !sameDay(entry.entryDate, payment.paymentDate))) {
      mismatchedLedger.push(receiptNo);
    }
  }

  const paymentReceipts = new Set(payments.map((payment) => payment?.receiptNo).filter((value) => typeof value === "string"));
  const ledgerWithoutPayment = ledgerEntries
    .filter((entry) => entry?.entryType === "PAYMENT" && typeof entry?.referenceCode === "string" && !paymentReceipts.has(entry.referenceCode))
    .map((entry) => entry.referenceCode);

  return { missingLedger, mismatchedLedger, duplicateLedger, ledgerWithoutPayment };
}
