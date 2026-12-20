import assert from "node:assert/strict";
import test from "node:test";
import { reconcilePaymentRecords } from "./payment-reconciliation.mjs";

test("finds complete payment records without reporting issues", () => {
  assert.deepEqual(reconcilePaymentRecords(
    [{ receiptNo: "R-1", studentCode: "S-1", amount: 500, paymentDate: "2026-12-20" }],
    [{ referenceCode: "R-1", entryType: "PAYMENT", studentCode: "S-1", credit: 500, entryDate: "2026-12-20T00:00:00.000Z" }],
  ), { missingLedger: [], mismatchedLedger: [], duplicateLedger: [], ledgerWithoutPayment: [] });
});

test("reports missing, mismatched, duplicate and ledger-only records", () => {
  const result = reconcilePaymentRecords(
    [
      { receiptNo: "R-MISSING", studentCode: "S-1", amount: 200, paymentDate: "2026-12-20" },
      { receiptNo: "R-BAD", studentCode: "S-2", amount: 300, paymentDate: "2026-12-20" },
      { receiptNo: "R-DUP", studentCode: "S-3", amount: 400, paymentDate: "2026-12-20" },
    ],
    [
      { referenceCode: "R-BAD", entryType: "PAYMENT", studentCode: "S-2", credit: 250, entryDate: "2026-12-20" },
      { referenceCode: "R-DUP", entryType: "PAYMENT", studentCode: "S-3", credit: 400, entryDate: "2026-12-20" },
      { referenceCode: "R-DUP", entryType: "PAYMENT", studentCode: "S-3", credit: 400, entryDate: "2026-12-20" },
      { referenceCode: "R-UNKNOWN", entryType: "PAYMENT", studentCode: "S-9", credit: 900, entryDate: "2026-12-20" },
    ],
  );
  assert.deepEqual(result, {
    missingLedger: ["R-MISSING"],
    mismatchedLedger: ["R-BAD"],
    duplicateLedger: ["R-DUP"],
    ledgerWithoutPayment: ["R-UNKNOWN"],
  });
});

test("flags a receipt and ledger payment whose dates do not match", () => {
  const result = reconcilePaymentRecords(
    [{ receiptNo: "R-DATE", studentCode: "S-1", amount: 500, paymentDate: "2026-12-21" }],
    [{ referenceCode: "R-DATE", entryType: "PAYMENT", studentCode: "S-1", credit: 500, entryDate: "2026-12-20T00:00:00.000Z" }],
  );
  assert.deepEqual(result.mismatchedLedger, ["R-DATE"]);
});
