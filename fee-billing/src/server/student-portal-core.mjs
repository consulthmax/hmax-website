import { hasAnyStaffPermission, normalizeStaffRole } from "./roles.mjs";

export function normalizeStudentCode(value) {
  const studentCode = typeof value === "string" ? value.trim().toUpperCase() : "";
  return /^[A-Z0-9-]{3,40}$/.test(studentCode) ? studentCode : "";
}

export function canReadOwnStudentRecords(roleRecord) {
  if (!roleRecord || roleRecord.isActive !== true || normalizeStaffRole(roleRecord.role) !== "student") return false;
  if (!normalizeStudentCode(roleRecord.studentCode)) return false;
  return hasAnyStaffPermission("student", roleRecord.assignedPermissions, ["VIEW_OWN_RECORDS"]);
}

export function summarizeStudentBalance(entries) {
  if (!Array.isArray(entries)) return null;
  return entries.reduce((balance, entry) => {
    const debit = Number(entry?.debit ?? 0);
    const credit = Number(entry?.credit ?? 0);
    if (!Number.isFinite(debit) || !Number.isFinite(credit) || debit < 0 || credit < 0) return NaN;
    return balance + debit - credit;
  }, 0);
}
