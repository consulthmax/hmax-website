import type { APIRoute } from "astro";
import { auth } from "@wix/essentials";
import { items } from "@wix/data";
import { members } from "@wix/members";
import { hasAnyStaffPermission, normalizeStaffRole } from "../../server/roles.mjs";
import { isStudentInAssignedBatch, parseAttendanceMonth, summarizeAttendanceMonth } from "../../server/attendance-core.mjs";

const STAFF = "HmaxStaffRoles";
const ATTENDANCE = "HmaxAttendance";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", Vary: "Cookie" },
});

export const GET: APIRoute = async ({ url }) => {
  try {
    let memberId: string | undefined;
    try {
      const current = await members.getCurrentMember();
      const member = (current as any)?.member ?? current;
      memberId = member?._id ?? member?.id;
    } catch {
      return json({ error: "Please sign in first." }, 401);
    }
    if (!memberId) return json({ error: "Please sign in first." }, 401);

    const query = auth.elevate(items.query);
    const staffResult = await query(STAFF).eq("userId", memberId).eq("isActive", true).limit(1).find();
    const staff = staffResult.items?.[0] as any;
    const role = normalizeStaffRole(staff?.role);
    if (!hasAnyStaffPermission(role, staff?.assignedPermissions, ["VIEW_ATTENDANCE", "MANAGE_ATTENDANCE"])) {
      return json({ error: "You do not have permission to view coaching attendance reports." }, 403);
    }

    const month = url.searchParams.get("month") ?? "";
    const range = parseAttendanceMonth(month);
    if (!range) return json({ error: "Choose a valid report month." }, 400);
    const result = await query(ATTENDANCE)
      .ge("attendanceDate", range.startDate)
      .lt("attendanceDate", range.endDate)
      .limit(1000)
      .find();
    if (result.hasNext?.()) return json({ error: "This month exceeds the safe 1,000-record report limit. No partial totals were shown." }, 503);

    const assignedBatches = Array.isArray(staff?.assignedBatches)
      ? staff.assignedBatches.filter((batch: unknown) => typeof batch === "string" && batch.trim()).map((batch: string) => batch.trim())
      : [];
    if (role === "teacher" && !assignedBatches.length) return json({ error: "No coaching batch is assigned to this teacher account." }, 403);
    const records = (result.items ?? []).filter((record: any) =>
      role !== "teacher" || isStudentInAssignedBatch(assignedBatches, record.batchName));
    const report = summarizeAttendanceMonth(records, month);
    if (!report) return json({ error: "Duplicate or invalid attendance data was found. The monthly report stopped for review." }, 409);
    return json(report);
  } catch (error) {
    console.error("GET /api/attendance-report failed", error);
    return json({ error: "Unable to load the coaching attendance report." }, 500);
  }
};
