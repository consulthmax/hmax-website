import assert from "node:assert/strict";
import test from "node:test";
import { hasAnyStaffRole, normalizeStaffRole } from "./roles.mjs";

test("normalizes valid staff role names", () => {
  assert.equal(normalizeStaffRole("  ACCOUNTANT "), "accountant");
  assert.equal(normalizeStaffRole(null), "");
  assert.equal(normalizeStaffRole({ role: "owner" }), "");
});

test("matches only roles in the route allow-list", () => {
  const allowed = ["owner", "admin", "accountant"];
  assert.equal(hasAnyStaffRole(" ACCOUNTANT ", allowed), true);
  assert.equal(hasAnyStaffRole("teacher", allowed), false);
  assert.equal(hasAnyStaffRole(undefined, allowed), false);
  assert.equal(hasAnyStaffRole("owner", []), false);
});
