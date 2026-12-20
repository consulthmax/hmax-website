import type { APIRoute } from "astro";
import { auth } from "@wix/essentials";
import { items } from "@wix/data";
import { members } from "@wix/members";
import { hasAnyStaffPermission, normalizeStaffRole } from "../../server/roles.mjs";
import { resolveBillingSettings } from "../../server/billing-settings.mjs";

const STAFF = "HmaxStaffRoles";
const SETTINGS = "HmaxSystemSettings";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", Vary: "Cookie" },
});

export const GET: APIRoute = async () => {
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
    if (!hasAnyStaffPermission(normalizeStaffRole(staff?.role), staff?.assignedPermissions, ["MANAGE_STUDENTS", "VIEW_REPORTS"])) {
      return json({ error: "You do not have permission to view billing defaults." }, 403);
    }
    const settingsResult = await query(SETTINGS).limit(100).find();
    if (settingsResult.hasNext?.()) return json({ error: "Billing settings exceed the safe review limit." }, 503);
    const settings = resolveBillingSettings((settingsResult.items ?? []).map((item: any) => ({
      settingKey: item.settingKey,
      settingValue: item.settingValue,
    })));
    if (!settings) return json({ error: "The standard fee or effective date is not configured correctly." }, 503);
    return json(settings);
  } catch (error) {
    console.error("GET /api/billing-settings failed", error);
    return json({ error: "Unable to load the saved billing defaults." }, 500);
  }
};
