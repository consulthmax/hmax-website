import assert from "node:assert/strict";
import test from "node:test";
import { canReadOwnStudentRecords, normalizeStudentCode, summarizeStudentBalance } from "./student-portal-core.mjs";

test("normalizes student IDs before exact account matching", () => {
  assert.equal(normalizeStudentCode(" hmx-2026-abcd "), "HMX-2026-ABCD");
  assert.equal(normalizeStudentCode("HMX_2026"), "");
  assert.equal(normalizeStudentCode(42), "");
});

test("only active student roles with the stored permission and a linked student ID pass", () => {
  const role = { role: "student", isActive: true, studentCode: "HMX-2026-ABCD", assignedPermissions: ["VIEW_OWN_RECORDS"] };
  assert.equal(canReadOwnStudentRecords(role), true);
  assert.equal(canReadOwnStudentRecords({ ...role, role: "teacher" }), false);
  assert.equal(canReadOwnStudentRecords({ ...role, isActive: false }), false);
  assert.equal(canReadOwnStudentRecords({ ...role, studentCode: "" }), false);
  assert.equal(canReadOwnStudentRecords({ ...role, assignedPermissions: [] }), false);
});

test("summarizes only finite non-negative fee ledger values", () => {
  assert.equal(summarizeStudentBalance([{ debit: 700, credit: 0 }, { debit: 0, credit: 500 }]), 200);
  assert.equal(summarizeStudentBalance([]), 0);
  assert.equal(summarizeStudentBalance([{ debit: -1, credit: 0 }]), Number.NaN);
  assert.equal(summarizeStudentBalance(null), null);
});
