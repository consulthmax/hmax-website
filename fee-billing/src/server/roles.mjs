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
