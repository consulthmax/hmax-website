import assert from "node:assert/strict";
import test from "node:test";
import { attendanceEventCode, attendanceKey, isStudentInAssignedBatch, normalizeAssignedBatches, normalizeAttendanceRecords, parseAttendanceDate, parseAttendanceMonth, summarizeAttendanceMonth } from "./attendance-core.mjs";

test("accepts valid business dates and rejects impossible dates", () => {
  assert.equal(parseAttendanceDate("2026-12-20")?.toISOString(), "2026-12-20T00:00:00.000Z");
  assert.equal(parseAttendanceDate("2026-02-30"), null);
  assert.equal(parseAttendanceDate("20/12/2026"), null);
});

test("normalizes attendance entries and rejects duplicate or unknown students/statuses", () => {
  assert.deepEqual(normalizeAttendanceRecords([{ studentCode: " hmx-2026-abcd ", status: "present" }]), [{ studentCode: "HMX-2026-ABCD", status: "PRESENT" }]);
  assert.equal(normalizeAttendanceRecords([{ studentCode: "HMX-1", status: "PRESENT" }, { studentCode: "HMX-1", status: "ABSENT" }]), null);
  assert.equal(normalizeAttendanceRecords([{ studentCode: "HMX-1", status: "UNKNOWN" }]), null);
  assert.equal(normalizeAttendanceRecords([]), null);
});

test("creates stable student/date keys and request audit keys", () => {
  assert.equal(attendanceKey("HMX-2026-ABCD", "2026-12-20"), "ATT-HMX-2026-ABCD-20261220");
  assert.equal(attendanceEventCode("d9fc4d8c-74d5-4bfb-bc68-27d6bfacd07f", "HMX-2026-ABCD"), "ATT-d9fc4d8c-74d5-4bfb-bc68-27d6bfacd07f-HMX-2026-ABCD");
});

test("teacher batch assignments must be known, unique and limited", () => {
  const known = ["Morning", "Evening"];
  assert.deepEqual(normalizeAssignedBatches([" Morning ", "Evening"], known), ["Morning", "Evening"]);
  assert.equal(normalizeAssignedBatches([], known), null);
  assert.deepEqual(normalizeAssignedBatches([], known, true), []);
  assert.equal(normalizeAssignedBatches(["Unknown"], known), null);
  assert.equal(normalizeAssignedBatches(["Morning", "Morning"], known), null);
  assert.equal(normalizeAssignedBatches(["Morning"], []), null);
});

test("teacher access checks exact server-assigned batch membership", () => {
  assert.equal(isStudentInAssignedBatch(["Morning"], "Morning"), true);
  assert.equal(isStudentInAssignedBatch(["Morning"], "Evening"), false);
  assert.equal(isStudentInAssignedBatch(["Morning"], ""), false);
});

test("validates a month and creates an exclusive date range", () => {
  assert.equal(parseAttendanceMonth("2026-13"), null);
  assert.equal(parseAttendanceMonth("26-01"), null);
  assert.equal(parseAttendanceMonth("2026-12").endDate.toISOString(), "2027-01-01T00:00:00.000Z");
});

test("summarizes monthly attendance by batch without exposing student details", () => {
  const report = summarizeAttendanceMonth([
    { studentCode: "S-1", attendanceDate: "2026-12-01T00:00:00.000Z", batchName: "Morning", status: "PRESENT" },
    { studentCode: "S-2", attendanceDate: "2026-12-01T00:00:00.000Z", batchName: "Morning", status: "LATE" },
    { studentCode: "S-3", attendanceDate: "2026-11-30T00:00:00.000Z", batchName: "Evening", status: "ABSENT" },
  ], "2026-12");
  assert.equal(report.marked, 2);
  assert.equal(report.present, 1);
  assert.equal(report.late, 1);
  assert.equal(report.attendanceDays, 1);
  assert.deepEqual(report.batches, [{ batchName: "Morning", marked: 2, present: 1, absent: 0, late: 1, excused: 0 }]);
  assert.equal("studentCode" in report, false);
});

test("stops a monthly report when duplicate or invalid attendance rows exist", () => {
  const row = { studentCode: "S-1", attendanceDate: "2026-12-01T00:00:00.000Z", batchName: "Morning", status: "PRESENT" };
  assert.equal(summarizeAttendanceMonth([row, row], "2026-12"), null);
  assert.equal(summarizeAttendanceMonth([{ ...row, status: "UNKNOWN" }], "2026-12"), null);
});
