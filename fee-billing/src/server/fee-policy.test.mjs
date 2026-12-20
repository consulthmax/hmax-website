import assert from "node:assert/strict";
import test from "node:test";
import { currentIndiaBillingMonth, defaultStudentMonthlyFee, resolveStudentMonthlyFee } from "./fee-policy.mjs";

const policy = { baseMonthlyFee: 500, higherClassMonthlyFee: 700, effectiveFrom: "2027-04-01" };

test("uses the saved current rate before April 2027", () => {
  assert.equal(resolveStudentMonthlyFee({ monthlyFee: 500, className: "Class 10" }, "2027-03", policy), 500);
});
test("raises only Classes 8–10 from April 2027", () => {
  for (const className of ["Class 8", "9", "Class X"]) assert.equal(resolveStudentMonthlyFee({ monthlyFee: 500, className }, "2027-04", policy), 700);
  assert.equal(resolveStudentMonthlyFee({ monthlyFee: 500, className: "Class 7" }, "2027-04", policy), 500);
});
test("Competition batch stays ₹500 even with a higher class label", () => {
  const student = { monthlyFee: 500, className: "Class 10", batchName: "Competition batch" };
  assert.equal(resolveStudentMonthlyFee(student, "2027-04", policy), 500);
  assert.equal(defaultStudentMonthlyFee(student, policy), 500);
});
test("suggests new student fee by class and rejects invalid stored rates", () => {
  assert.equal(defaultStudentMonthlyFee({ className: "Class 8" }, policy), 700);
  assert.equal(defaultStudentMonthlyFee({ className: "Class 7" }, policy), 500);
  assert.equal(resolveStudentMonthlyFee({ monthlyFee: "bad" }, "2027-04", policy), null);
});
test("uses India time to identify the current billing month", () => {
  assert.equal(currentIndiaBillingMonth(new Date("2027-03-31T18:30:00.000Z")), "2027-04");
});
