import assert from "node:assert/strict";
import test from "node:test";
import { reconcilePaymentRecords } from "./payment-reconciliation.mjs";

test("finds complete payment records without reporting issues", () => {
  assert.deepEqual(reconcilePaymentRecords(
    [{ receiptNo: "R-1", studentCode: "S-1", amount: 500 }],
    [{ referenceCode: "R-1", entryType: "PAYMENT", studentCode: "S-1", credit: 500 }],
  ), { missingLedger: [], mismatchedLedger: [], duplicateLedger: [], ledgerWithoutPayment: [] });
});

test("reports missing, mismatched, duplicate and ledger-only records", () => {
  const result = reconcilePaymentRecords(
    [
      { receiptNo: "R-MISSING", studentCode: "S-1", amount: 200 },
      { receiptNo: "R-BAD", studentCode: "S-2", amount: 300 },
      { receiptNo: "R-DUP", studentCode: "S-3", amount: 400 },
    ],
    [
      { referenceCode: "R-BAD", entryType: "PAYMENT", studentCode: "S-2", credit: 250 },
      { referenceCode: "R-DUP", entryType: "PAYMENT", studentCode: "S-3", credit: 400 },
      { referenceCode: "R-DUP", entryType: "PAYMENT", studentCode: "S-3", credit: 400 },
      { referenceCode: "R-UNKNOWN", entryType: "PAYMENT", studentCode: "S-9", credit: 900 },
    ],
  );
  assert.deepEqual(result, {
    missingLedger: ["R-MISSING"],
    mismatchedLedger: ["R-BAD"],
    duplicateLedger: ["R-DUP"],
    ledgerWithoutPayment: ["R-UNKNOWN"],
  });
});
