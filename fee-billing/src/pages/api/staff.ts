import type { APIRoute } from "astro";
import { auth } from "@wix/essentials";
import { items } from "@wix/data";
import { members } from "@wix/members";
import { mutationRequestError } from "../../server/request-guards.mjs";
import { defaultPermissionsForRole, hasAnyStaffPermission, normalizeStaffRole } from "../../server/roles.mjs";
import { normalizeAssignedBatches } from "../../server/attendance-core.mjs";

const STAFF = "HmaxStaffRoles";
const AUDIT = "HmaxAuditLogs";
const STUDENTS = "HmaxStudents";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });

async function access() {
  let id: string | undefined;
  try {
    const current = await members.getCurrentMember();
    const member = (current as any)?.member ?? current;
    id = member?._id ?? member?.id;
  } catch {
    return { ok: false as const, status: 401, error: "Please sign in first." };
  }
  if (!id) return { ok: false as const, status: 401, error: "Please sign in first." };
  const query = auth.elevate(items.query);
  const result = await query(STAFF).eq("userId", id).eq("isActive", true).limit(1).find();
  const staff = result.items?.[0] as any;
  const role = normalizeStaffRole(staff?.role);
  if (!hasAnyStaffPermission(role, staff?.assignedPermissions, ["MANAGE_STAFF"])) return { ok: false as const, status: 403, error: "You do not have permission to manage staff access." };
  return { ok: true as const, id, role };
}

export const GET: APIRoute = async () => {
  try {
    const actor = await access();
    if (!actor.ok) return json({ error: actor.error }, actor.status);
    const query = auth.elevate(items.query);
    const [result, students] = await Promise.all([
      query(STAFF).limit(200).find(),
      query(STUDENTS).eq("accountStatus", "ACTIVE").limit(1000).find(),
    ]);
    if (students.hasNext?.()) return json({ error: "The active student list is too large to safely load batch assignments." }, 503);
    const availableBatches = [...new Set((students.items ?? []).map((item: any) => String(item.batchName ?? "").trim()).filter(Boolean))].sort();
    return json({
      availableBatches,
      staff: (result.items ?? []).map((item: any) => ({ userId: item.userId, displayName: item.displayName, role: item.role, studentCode: item.studentCode ?? "", assignedBatches: Array.isArray(item.assignedBatches) ? item.assignedBatches : [], isActive: item.isActive, createdAt: item.createdAt })),
    });
  } catch (error) {
    console.error("GET staff", error);
    return json({ error: "Unable to load staff register." }, 500);
  }
};

export const POST: APIRoute = async ({ request }) => {
  try {
    const requestError = mutationRequestError(request);
    if (requestError) return json({ error: requestError.error }, requestError.status);
    const actor = await access();
    if (!actor.ok) return json({ error: actor.error }, actor.status);
    const body = await request.json();
    const userId = String(body?.userId ?? "").trim();
    const displayName = String(body?.displayName ?? "").trim().slice(0, 100);
    const role = normalizeStaffRole(body?.role);
    const studentCode = typeof body?.studentCode === "string" ? body.studentCode.trim().toUpperCase() : "";
    const permissions = defaultPermissionsForRole(role);
    const rawBatches = Array.isArray(body?.assignedBatches) ? body.assignedBatches : [];
    if (!userId || userId.length > 100 || !displayName || !permissions || role === "owner") return json({ error: "Enter a valid Member ID, name and role." }, 400);
    if (role === "student" && !/^[A-Z0-9-]{3,40}$/.test(studentCode)) return json({ error: "Enter the student's exact H-MAX Student ID." }, 400);
    if (role !== "student" && studentCode) return json({ error: "A Student ID can only be linked to a student login." }, 400);
    if (role !== "teacher" && rawBatches.length) return json({ error: "Batch access can only be assigned to a teacher." }, 400);
    if (role === "admin" && actor.role !== "owner") return json({ error: "Only the owner can grant Admin access." }, 403);
    const query = auth.elevate(items.query);
    let assignedBatches: string[] = [];
    if (role === "teacher") {
      const students = await query(STUDENTS).eq("accountStatus", "ACTIVE").limit(1000).find();
      if (students.hasNext?.()) return json({ error: "The active student list exceeds 1,000 records. Teacher batch access was not granted." }, 503);
      const knownBatches = [...new Set((students.items ?? []).map((item: any) => String(item.batchName ?? "").trim()).filter(Boolean))];
      const normalized = normalizeAssignedBatches(rawBatches, knownBatches);
      if (!normalized) return json({ error: "Select one to twenty existing coaching batches for this teacher." }, 400);
      assignedBatches = normalized;
    }
    if (role === "student") {
      const student = await query("HmaxStudents").eq("studentCode", studentCode).eq("accountStatus", "ACTIVE").limit(1).find();
      if (!student.items?.length) return json({ error: "The active student record was not found. Check the Student ID." }, 404);
      const linked = await query(STAFF).eq("studentCode", studentCode).eq("isActive", true).limit(1).find();
      if (linked.items?.length) return json({ error: "This student record is already linked to an account. Ask the owner to review it." }, 409);
    }
    const existing = await query(STAFF).eq("userId", userId).limit(1).find();
    if (existing.items?.length) return json({ error: "This member already has a staff record. Ask the owner to review the existing access." }, 409);
    const insert = auth.elevate(items.insert);
    const record = await insert(STAFF, { userId, displayName, role, studentCode, assignedBatches, isActive: true, assignedPermissions: permissions, createdAt: new Date() });
    await insert(AUDIT, { eventCode: `STAFF-ADD-${record._id}`, eventType: "STAFF_ACCESS_GRANTED", recordType: STAFF, recordId: record._id, performedBy: actor.id, eventDate: new Date(), details: JSON.stringify({ userId, displayName, role, studentCode: studentCode || undefined, assignedBatches: assignedBatches.length ? assignedBatches : undefined, assignedPermissions: permissions }) });
    return json({ staff: { userId, displayName, role, studentCode, assignedBatches, isActive: true, assignedPermissions: permissions, createdAt: new Date().toISOString() } }, 201);
  } catch (error) {
    console.error("POST staff", error);
    return json({ error: "Staff access could not be saved." }, 500);
  }
};

export const PATCH: APIRoute = async ({ request }) => {
  try {
    const requestError = mutationRequestError(request);
    if (requestError) return json({ error: requestError.error }, requestError.status);
    const actor = await access();
    if (!actor.ok) return json({ error: actor.error }, actor.status);
    const body = await request.json();
    const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
    if (!userId || userId.length > 100 || !Array.isArray(body?.assignedBatches)) return json({ error: "Choose a teacher and submit a valid batch assignment." }, 400);

    const query = auth.elevate(items.query);
    const [staffResult, studentResult] = await Promise.all([
      query(STAFF).eq("userId", userId).limit(2).find(),
      query(STUDENTS).eq("accountStatus", "ACTIVE").limit(1000).find(),
    ]);
    if (studentResult.hasNext?.()) return json({ error: "The active student list exceeds 1,000 records. Batch access was not changed." }, 503);
    if ((staffResult.items ?? []).length !== 1) return json({ error: "The staff account was not found uniquely. No access was changed." }, 404);
    const staff = staffResult.items?.[0] as any;
    if (normalizeStaffRole(staff?.role) !== "teacher" || staff?.isActive !== true) return json({ error: "Only an active teacher's batch assignment can be changed here." }, 409);

    const knownBatches = [...new Set((studentResult.items ?? []).map((item: any) => String(item.batchName ?? "").trim()).filter(Boolean))];
    const assignedBatches = normalizeAssignedBatches(body.assignedBatches, knownBatches, true);
    if (!assignedBatches) return json({ error: "Select up to twenty existing coaching batches. No access was changed." }, 400);
    const previousBatches = Array.isArray(staff.assignedBatches) ? staff.assignedBatches.filter((batch: unknown) => typeof batch === "string") : [];
    if (JSON.stringify([...previousBatches].sort()) === JSON.stringify([...assignedBatches].sort())) {
      return json({ changed: false, staff: { userId, displayName: staff.displayName, assignedBatches } });
    }

    const update = auth.elevate(items.update);
    await update(STAFF, { ...staff, assignedBatches });
    const insert = auth.elevate(items.insert);
    await insert(AUDIT, {
      eventCode: `STAFF-BATCH-${crypto.randomUUID()}`,
      eventType: "STAFF_BATCH_ASSIGNMENT_CHANGED",
      recordType: STAFF,
      recordId: staff._id,
      performedBy: actor.id,
      eventDate: new Date(),
      details: JSON.stringify({ userId, previousBatches, assignedBatches }),
    });
    return json({ changed: true, staff: { userId, displayName: staff.displayName, assignedBatches } });
  } catch (error) {
    console.error("PATCH staff batches", error);
    return json({ error: "Batch assignment update did not finish. Refresh the staff register before retrying." }, 500);
  }
};
