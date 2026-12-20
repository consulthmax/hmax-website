export const ATTENDANCE_STATUSES = Object.freeze(["PRESENT", "ABSENT", "LATE", "EXCUSED"]);
export const MAX_ATTENDANCE_BATCH = 500;

export function parseAttendanceDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
}

export function normalizeAttendanceRecords(value) {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_ATTENDANCE_BATCH) return null;
  const records = [];
  const seen = new Set();
  for (const item of value) {
    const studentCode = typeof item?.studentCode === "string" ? item.studentCode.trim().toUpperCase() : "";
    const status = typeof item?.status === "string" ? item.status.trim().toUpperCase() : "";
    if (!/^[A-Z0-9-]{3,40}$/.test(studentCode) || !ATTENDANCE_STATUSES.includes(status) || seen.has(studentCode)) return null;
    seen.add(studentCode);
    records.push({ studentCode, status });
  }
  return records;
}

export function attendanceKey(studentCode, attendanceDate) {
  return `ATT-${studentCode}-${attendanceDate.replaceAll("-", "")}`;
}

export function attendanceEventCode(requestId, studentCode) {
  return `ATT-${requestId}-${studentCode}`;
}

export function normalizeAssignedBatches(value, knownBatchNames, allowEmpty = false) {
  if (!Array.isArray(value) || value.length > 20 || (!allowEmpty && value.length < 1)) return null;
  if (allowEmpty && value.length === 0) return [];
  const known = new Set(knownBatchNames.filter((name) => typeof name === "string").map((name) => name.trim()).filter(Boolean));
  const batches = value.map((name) => typeof name === "string" ? name.trim() : "");
  if (batches.some((name) => !name || name.length > 80 || !known.has(name)) || new Set(batches).size !== batches.length) return null;
  return batches;
}

export function isStudentInAssignedBatch(assignedBatches, studentBatch) {
  const batch = typeof studentBatch === "string" ? studentBatch.trim() : "";
  return Array.isArray(assignedBatches) && batch !== "" && assignedBatches.some((name) => name === batch);
}

export function parseAttendanceMonth(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}$/.test(value)) return null;
  const [year, month] = value.split("-").map(Number);
  if (year < 2000 || month < 1 || month > 12) return null;
  return {
    startDate: new Date(Date.UTC(year, month - 1, 1)),
    endDate: new Date(Date.UTC(year, month, 1)),
  };
}

export function summarizeAttendanceMonth(records, month) {
  if (!Array.isArray(records) || !parseAttendanceMonth(month)) return null;
  const batchMap = new Map();
  const seen = new Set();
  let marked = 0;
  let present = 0;
  let absent = 0;
  let late = 0;
  let excused = 0;
  const dates = new Set();

  for (const record of records) {
    const dateValue = record?.attendanceDate instanceof Date
      ? record.attendanceDate.toISOString().slice(0, 10)
      : typeof record?.attendanceDate === "string" ? record.attendanceDate.slice(0, 10) : "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue) || dateValue.slice(0, 7) !== month) continue;
    const studentCode = typeof record?.studentCode === "string" ? record.studentCode.trim().toUpperCase() : "";
    const status = typeof record?.status === "string" ? record.status.trim().toUpperCase() : "";
    if (!studentCode || !ATTENDANCE_STATUSES.includes(status)) return null;
    const key = `${dateValue}\u0000${studentCode}`;
    if (seen.has(key)) return null;
    seen.add(key);

    const batchName = typeof record?.batchName === "string" && record.batchName.trim() ? record.batchName.trim() : "Unassigned batch";
    const batch = batchMap.get(batchName) ?? { batchName, marked: 0, present: 0, absent: 0, late: 0, excused: 0 };
    batch.marked += 1;
    batch[status.toLowerCase()] += 1;
    batchMap.set(batchName, batch);
    marked += 1;
    if (status === "PRESENT") present += 1;
    if (status === "ABSENT") absent += 1;
    if (status === "LATE") late += 1;
    if (status === "EXCUSED") excused += 1;
    dates.add(dateValue);
  }

  return {
    month,
    marked,
    present,
    absent,
    late,
    excused,
    attendanceDays: dates.size,
    batches: [...batchMap.values()].sort((left, right) => left.batchName.localeCompare(right.batchName)),
  };
}
