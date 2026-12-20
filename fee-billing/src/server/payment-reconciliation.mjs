/** Compare payment register entries with their expected fee-ledger entry. */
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
    if (matching.some((entry) => Number(entry.credit) !== Number(payment.amount) || String(entry.studentCode) !== String(payment.studentCode))) {
      mismatchedLedger.push(receiptNo);
    }
  }

  const paymentReceipts = new Set(payments.map((payment) => payment?.receiptNo).filter((value) => typeof value === "string"));
  const ledgerWithoutPayment = ledgerEntries
    .filter((entry) => entry?.entryType === "PAYMENT" && typeof entry?.referenceCode === "string" && !paymentReceipts.has(entry.referenceCode))
    .map((entry) => entry.referenceCode);

  return { missingLedger, mismatchedLedger, duplicateLedger, ledgerWithoutPayment };
}
