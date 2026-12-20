import type { APIRoute } from "astro";
import { auth } from "@wix/essentials";
import { items } from "@wix/data";
import { members } from "@wix/members";
import { mutationRequestError } from "../../server/request-guards.mjs";
import { defaultPermissionsForRole, hasAnyStaffPermission, normalizeStaffRole } from "../../server/roles.mjs";

const STAFF = "HmaxStaffRoles";
const AUDIT = "HmaxAuditLogs";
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
    const result = await query(STAFF).limit(200).find();
    return json({ staff: (result.items ?? []).map((item: any) => ({ userId: item.userId, displayName: item.displayName, role: item.role, isActive: item.isActive, createdAt: item.createdAt })) });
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
    const permissions = defaultPermissionsForRole(role);
    if (!userId || userId.length > 100 || !displayName || !permissions || role === "owner") return json({ error: "Enter a valid Member ID, name and role." }, 400);
    if (role === "admin" && actor.role !== "owner") return json({ error: "Only the owner can grant Admin access." }, 403);
    const query = auth.elevate(items.query);
    const existing = await query(STAFF).eq("userId", userId).limit(1).find();
    if (existing.items?.length) return json({ error: "This member already has a staff record. Ask the owner to review the existing access." }, 409);
    const insert = auth.elevate(items.insert);
    const record = await insert(STAFF, { userId, displayName, role, isActive: true, assignedPermissions: permissions, createdAt: new Date() });
    await insert(AUDIT, { eventCode: `STAFF-ADD-${record._id}`, eventType: "STAFF_ACCESS_GRANTED", recordType: STAFF, recordId: record._id, performedBy: actor.id, eventDate: new Date(), details: JSON.stringify({ userId, displayName, role, assignedPermissions: permissions }) });
    return json({ staff: { userId, displayName, role, isActive: true, assignedPermissions: permissions, createdAt: new Date().toISOString() } }, 201);
  } catch (error) {
    console.error("POST staff", error);
    return json({ error: "Staff access could not be saved." }, 500);
  }
};
