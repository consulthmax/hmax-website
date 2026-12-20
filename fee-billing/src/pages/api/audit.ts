import type { APIRoute } from "astro";
import { auth } from "@wix/essentials";
import { items } from "@wix/data";
import { members } from "@wix/members";
import { hasAnyStaffPermission, normalizeStaffRole } from "../../server/roles.mjs";

const STAFF = "HmaxStaffRoles";
const AUDIT = "HmaxAuditLogs";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Vary": "Cookie" },
});

async function authorize() {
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
  if (!hasAnyStaffPermission(role, staff?.assignedPermissions, ["VIEW_AUDIT_LOG"])) {
    return { ok: false as const, status: 403, error: "Owner or admin access is required to view the audit trail." };
  }
  return { ok: true as const };
}

export const GET: APIRoute = async ({ url }) => {
  try {
    const access = await authorize();
    if (!access.ok) return json({ error: access.error }, access.status);

    const requested = Number(url.searchParams.get("limit") ?? 100);
    const limit = Number.isInteger(requested) ? Math.min(200, Math.max(1, requested)) : 100;
    const query = auth.elevate(items.query);
    const result = await query(AUDIT).descending("eventDate").limit(limit).find();
    const events = (result.items ?? []).map((event: any) => ({
      eventCode: event.eventCode,
      eventType: event.eventType,
      recordType: event.recordType,
      recordId: event.recordId,
      studentCode: event.studentCode,
      performedBy: event.performedBy,
      eventDate: event.eventDate,
      details: event.details,
    }));
    return json({ events, hasMore: result.hasNext?.() ?? false, limit, asOf: new Date().toISOString() });
  } catch (error) {
    console.error("GET /api/audit failed", error);
    return json({ error: "Unable to load the audit trail." }, 500);
  }
};
