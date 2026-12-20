export const STUDENT_PAGE_SIZE = 100;
export const STUDENT_MAX_OFFSET = 10000;

export function parseStudentOffset(value) {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return 0;
  const offset = Number(value);
  if (!Number.isSafeInteger(offset)) return 0;
  return Math.min(Math.floor(offset / STUDENT_PAGE_SIZE) * STUDENT_PAGE_SIZE, STUDENT_MAX_OFFSET);
}
