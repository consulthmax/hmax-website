import assert from "node:assert/strict";
import test from "node:test";
import {
  defaultPermissionsForRole,
  hasAnyStaffPermission,
  hasAnyStaffRole,
  normalizeStaffRole,
} from "./roles.mjs";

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

test("returns the reviewed default permissions for current workspace roles", () => {
  assert.deepEqual(defaultPermissionsForRole("owner"), ["ALL"]);
  assert.deepEqual(defaultPermissionsForRole("accountant"), [
    "VIEW_STUDENTS",
    "VIEW_LEDGER",
    "RECORD_PAYMENTS",
    "VIEW_REPORTS",
  ]);
  assert.deepEqual(defaultPermissionsForRole("teacher"), ["VIEW_OWN_BATCH", "VIEW_ATTENDANCE", "MANAGE_ATTENDANCE"]);
  assert.ok(defaultPermissionsForRole("manager")?.includes("VIEW_ATTENDANCE"));
  assert.deepEqual(defaultPermissionsForRole("unknown"), null);
});

test("requires a stored permission allowed for that role", () => {
  assert.equal(hasAnyStaffPermission("owner", ["ALL"], ["MANAGE_STAFF"]), true);
  assert.equal(hasAnyStaffPermission("admin", ["MANAGE_STAFF"], ["MANAGE_STAFF"]), true);
  assert.equal(hasAnyStaffPermission("accountant", ["VIEW_LEDGER"], ["VIEW_LEDGER"]), true);
  assert.equal(hasAnyStaffPermission("accountant", ["MANAGE_STAFF"], ["MANAGE_STAFF"]), false);
  assert.equal(hasAnyStaffPermission("owner", [], ["MANAGE_STAFF"]), false);
  assert.equal(hasAnyStaffPermission("teacher", ["VIEW_OWN_BATCH"], ["VIEW_REPORTS"]), false);
  assert.equal(hasAnyStaffPermission("teacher", ["MANAGE_ATTENDANCE"], ["MANAGE_ATTENDANCE"]), true);
  assert.equal(hasAnyStaffPermission("teacher", ["VIEW_ATTENDANCE"], ["VIEW_ATTENDANCE"]), true);
});
