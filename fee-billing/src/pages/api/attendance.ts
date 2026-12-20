import type { APIRoute } from "astro";
import { auth } from "@wix/essentials";
import { items } from "@wix/data";
import { members } from "@wix/members";
import { mutationRequestError } from "../../server/request-guards.mjs";
import { attendanceEventCode, attendanceKey, isStudentInAssignedBatch, normalizeAttendanceRecords, parseAttendanceDate } from "../../server/attendance-core.mjs";
import { hasAnyStaffPermission, normalizeStaffRole } from "../../server/roles.mjs";

const ATTENDANCE = "HmaxAttendance";
const STUDENTS = "HmaxStudents";
const STAFF = "HmaxStaffRoles";
const AUDIT = "HmaxAuditLogs";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", Vary: "Cookie" } });

async function authorize(required: string[]) {
  let memberId: string | undefined;
  try {
    const current = await members.getCurrentMember();
    const member = (current as any)?.member ?? current;
    memberId = member?._id ?? member?.id;
  } catch {
    return { ok: false as const, status: 401, error: "Please sign in first." };
  }
  if (!memberId) return { ok: false as const, status: 401, error: "Please sign in first." };
  const query = auth.elevate(items.query);
  const result = await query(STAFF).eq("userId", memberId).eq("isActive", true).limit(1).find();
  const staff = result.items?.[0] as any;
  const role = normalizeStaffRole(staff?.role);
  if (!hasAnyStaffPermission(role, staff?.assignedPermissions, required)) {
    return { ok: false as const, status: 403, error: "You do not have permission to manage coaching attendance." };
  }
  const assignedBatches = Array.isArray(staff?.assignedBatches) ? staff.assignedBatches.filter((batch: unknown) => typeof batch === "string" && batch.trim()).map((batch: string) => batch.trim()) : [];
  if (role === "teacher" && !assignedBatches.length) return { ok: false as const, status: 403, error: "No coaching batch is assigned to this teacher account." };
  return { ok: true as const, memberId, role, assignedBatches };
}

export const GET: APIRoute = async ({ url }) => {
  try {
    const access = await authorize(["VIEW_ATTENDANCE", "MANAGE_ATTENDANCE"]);
    if (!access.ok) return json({ error: access.error }, access.status);
    const dateValue = url.searchParams.get("date") ?? "";
    const attendanceDate = parseAttendanceDate(dateValue);
    if (!attendanceDate) return json({ error: "Choose a valid attendance date." }, 400);
    const requestedBatch = (url.searchParams.get("batch") ?? "").trim().slice(0, 80);
    if (access.role === "teacher" && requestedBatch && !access.assignedBatches.includes(requestedBatch)) return json({ error: "This coaching batch is not assigned to your account." }, 403);

    const query = auth.elevate(items.query);
    const [studentResult, attendanceResult] = await Promise.all([
      query(STUDENTS).eq("accountStatus", "ACTIVE").descending("fullName").limit(1000).find(),
      query(ATTENDANCE).eq("attendanceDate", attendanceDate).limit(1000).find(),
    ]);
    if (studentResult.hasNext?.() || attendanceResult.hasNext?.()) {
      return json({ error: "The attendance roster exceeds the safe 1,000-record review limit. No partial roster was shown." }, 503);
    }
    const marks = new Map((attendanceResult.items ?? []).map((item: any) => [String(item.studentCode), item]));
    const visibleStudents = access.role === "teacher"
      ? (studentResult.items ?? []).filter((item: any) => isStudentInAssignedBatch(access.assignedBatches, item.batchName))
      : (studentResult.items ?? []);
    const students = visibleStudents
      .filter((item: any) => !requestedBatch || String(item.batchName ?? "") === requestedBatch)
      .map((item: any) => {
        const mark = marks.get(String(item.studentCode)) as any;
        return { studentCode: item.studentCode, fullName: item.fullName, className: item.className, batchName: item.batchName, status: mark?.status ?? "", markedAt: mark?.markedAt ?? null };
      });
    const batches = access.role === "teacher"
      ? [...new Set(visibleStudents.map((item: any) => String(item.batchName ?? "").trim()).filter(Boolean))].sort()
      : [...new Set((studentResult.items ?? []).map((item: any) => String(item.batchName ?? "").trim()).filter(Boolean))].sort();
    return json({ date: dateValue, batch: requestedBatch, batches, students, asOf: new Date().toISOString() });
  } catch (error) {
    console.error("GET /api/attendance failed", error);
    return json({ error: "Unable to load coaching attendance." }, 500);
  }
};

export const POST: APIRoute = async ({ request }) => {
  try {
    const requestError = mutationRequestError(request);
    if (requestError) return json({ error: requestError.error }, requestError.status);
    const access = await authorize(["MANAGE_ATTENDANCE"]);
    if (!access.ok) return json({ error: access.error }, access.status);
    const body = await request.json();
    const requestId = typeof body?.requestId === "string" ? body.requestId.trim().toLowerCase() : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(requestId)) return json({ error: "Attendance request is missing its retry key. Refresh and try again." }, 400);
    const dateValue = typeof body?.date === "string" ? body.date : "";
    const attendanceDate = parseAttendanceDate(dateValue);
    const records = normalizeAttendanceRecords(body?.records);
    if (!attendanceDate || !records) return json({ error: "Choose a valid date and submit one valid attendance status per student." }, 400);

    const query = auth.elevate(items.query);
    const activeResult = await query(STUDENTS).eq("accountStatus", "ACTIVE").limit(1000).find();
    if (activeResult.hasNext?.()) return json({ error: "The active student register exceeds 1,000 entries. Attendance saving is stopped until full student paging is enabled." }, 503);
    const activeStudents = new Map((activeResult.items ?? []).map((student: any) => [String(student.studentCode).toUpperCase(), student]));
    const selected = records.map((record) => ({ record, student: activeStudents.get(record.studentCode) as any }));
    if (selected.some(({ student }) => !student)) return json({ error: "One or more selected students are missing or inactive. Refresh the roster and try again." }, 409);
    if (access.role === "teacher" && selected.some(({ student }) => !isStudentInAssignedBatch(access.assignedBatches, student.batchName))) {
      return json({ error: "One or more students are outside your assigned coaching batches." }, 403);
    }

    const insert = auth.elevate(items.insert);
    const update = auth.elevate(items.update);
    const now = new Date();
    const saved: string[] = [];
    const unchanged: string[] = [];
    for (const { record, student } of selected) {
      const key = attendanceKey(record.studentCode, dateValue);
      const eventCode = attendanceEventCode(requestId, record.studentCode);
      const [eventResult, markResult] = await Promise.all([
        query(AUDIT).eq("eventCode", eventCode).limit(1).find(),
        query(ATTENDANCE).eq("attendanceKey", key).limit(2).find(),
      ]);
      if (eventResult.items?.length) {
        unchanged.push(record.studentCode);
        continue;
      }
      if (markResult.items?.length > 1) return json({ error: "Duplicate attendance rows were found for a student and date. Stop and reconcile before continuing." }, 409);
      const existing = markResult.items?.[0] as any;
      const existingDate = existing?.attendanceDate ? new Date(existing.attendanceDate) : null;
      if (existing && (String(existing.studentCode) !== record.studentCode || !existingDate || Number.isNaN(existingDate.getTime()) || existingDate.toISOString().slice(0, 10) !== dateValue)) {
        return json({ error: "The matching attendance row does not agree with this request. Stop and review the register." }, 409);
      }
      if (!existing) {
        await insert(ATTENDANCE, {
          attendanceKey: key,
          studentCode: record.studentCode,
          studentName: String(student.fullName ?? ""),
          className: String(student.className ?? ""),
          batchName: String(student.batchName ?? ""),
          attendanceDate,
          status: record.status,
          markedBy: access.memberId,
          markedAt: now,
        });
      } else if (String(existing.status) !== record.status) {
        await update(ATTENDANCE, { ...existing, status: record.status, markedBy: access.memberId, markedAt: now, attendanceDate });
      }
      await insert(AUDIT, {
        eventCode,
        eventType: existing ? String(existing.status) === record.status ? "ATTENDANCE_CONFIRMED" : "ATTENDANCE_UPDATED" : "ATTENDANCE_MARKED",
        recordType: ATTENDANCE,
        recordId: key,
        studentCode: record.studentCode,
        performedBy: access.memberId,
        eventDate: now,
        details: JSON.stringify({ date: dateValue, status: record.status }),
      });
      saved.push(record.studentCode);
    }
    return json({ date: dateValue, saved: saved.length, unchanged: unchanged.length, message: "Attendance saved." }, 200);
  } catch (error) {
    console.error("POST /api/attendance failed", error);
    return json({ error: "Attendance saving did not finish. Retry the same submission to resume completed steps." }, 500);
  }
};
