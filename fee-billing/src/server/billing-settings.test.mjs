import assert from "node:assert/strict";
import test from "node:test";
import { resolveBillingSettings } from "./billing-settings.mjs";

test("reads the existing standard fee and effective date settings", () => {
  assert.deepEqual(resolveBillingSettings([
    { settingKey: "DEFAULT_MONTHLY_FEE", settingValue: { amount: 700 } },
    { settingKey: "DEFAULT_FEE_EFFECTIVE_FROM", settingValue: { date: "2027-04-01" } },
    { settingKey: "CURRENCY", settingValue: { currency: "INR" } },
  ]), { defaultMonthlyFee: 700, baseMonthlyFee: 500, effectiveFrom: "2027-04-01", currency: "INR" });
});

test("rejects missing or invalid fee settings instead of inventing defaults", () => {
  assert.equal(resolveBillingSettings([]), null);
  assert.equal(resolveBillingSettings([
    { settingKey: "DEFAULT_MONTHLY_FEE", settingValue: { amount: -1 } },
    { settingKey: "DEFAULT_FEE_EFFECTIVE_FROM", settingValue: { date: "2027-04-01" } },
  ]), null);
  assert.equal(resolveBillingSettings([
    { settingKey: "DEFAULT_MONTHLY_FEE", settingValue: { amount: 700 } },
    { settingKey: "DEFAULT_FEE_EFFECTIVE_FROM", settingValue: { date: "2027-02-30" } },
  ]), null);
});
