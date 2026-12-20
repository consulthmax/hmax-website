/**
 * Normalize a staff role stored in Wix CMS or received by a server route.
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeStaffRole(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

/**
 * Check whether a normalized staff role belongs to a route's allow-list.
 * @param {unknown} value
 * @param {readonly string[]} allowedRoles
 * @returns {boolean}
 */
export function hasAnyStaffRole(value, allowedRoles) {
  const role = normalizeStaffRole(value);
  return role !== "" && allowedRoles.some((allowed) => role === normalizeStaffRole(allowed));
}

const DEFAULT_PERMISSIONS = Object.freeze({
  owner: ["ALL"],
  admin: [
    "VIEW_STUDENTS",
    "VIEW_LEDGER",
    "VIEW_REPORTS",
    "VIEW_AUDIT_LOG",
    "MANAGE_STUDENTS",
    "MANAGE_BILLING",
    "MANAGE_PAYMENTS",
    "MANAGE_STAFF",
    "VIEW_ATTENDANCE",
    "MANAGE_ATTENDANCE",
  ],
  manager: ["VIEW_STUDENTS", "VIEW_REPORTS", "VIEW_ATTENDANCE"],
  accountant: ["VIEW_STUDENTS", "VIEW_LEDGER", "RECORD_PAYMENTS", "VIEW_REPORTS"],
  teacher: ["VIEW_OWN_BATCH", "VIEW_ATTENDANCE", "MANAGE_ATTENDANCE"],
  student: ["VIEW_OWN_RECORDS"],
});

/**
 * Return the permissions assigned to a newly created staff role.
 * @param {unknown} roleValue
 * @returns {string[] | null}
 */
export function defaultPermissionsForRole(roleValue) {
  const role = normalizeStaffRole(roleValue);
  const permissions = DEFAULT_PERMISSIONS[role];
  return permissions ? [...permissions] : null;
}

/**
 * Enforce both the role's maximum permission set and the permissions stored on its staff record.
 * @param {unknown} roleValue
 * @param {unknown} assignedPermissions
 * @param {readonly string[]} requiredAny
 * @returns {boolean}
 */
export function hasAnyStaffPermission(roleValue, assignedPermissions, requiredAny) {
  const role = normalizeStaffRole(roleValue);
  const roleMaximum = DEFAULT_PERMISSIONS[role];
  if (!roleMaximum || !Array.isArray(assignedPermissions) || requiredAny.length === 0) return false;

  const assigned = assignedPermissions
    .filter((permission) => typeof permission === "string")
    .map((permission) => permission.trim().toUpperCase());
  if (role === "owner" && assigned.includes("ALL")) return true;

  const validForRole = assigned.filter((permission) => roleMaximum.includes(permission));
  return requiredAny.some((permission) => validForRole.includes(permission.trim().toUpperCase()));
}
