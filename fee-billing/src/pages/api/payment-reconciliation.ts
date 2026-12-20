import type { APIRoute } from "astro";
import { auth } from "@wix/essentials";
import { items } from "@wix/data";
import { members } from "@wix/members";
import { hasAnyStaffPermission, normalizeStaffRole } from "../../server/roles.mjs";
import { reconcilePaymentRecords } from "../../server/payment-reconciliation.mjs";

const STAFF = "HmaxStaffRoles";
const PAYMENTS = "HmaxPayments";
const LEDGER = "HmaxFeeLedger";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", Vary: "Cookie" } });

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
    if (!hasAnyStaffPermission(normalizeStaffRole(staff?.role), staff?.assignedPermissions, ["MANAGE_PAYMENTS"])) {
      return json({ error: "You do not have permission to review payment reconciliation." }, 403);
    }

    const [paymentResult, ledgerResult] = await Promise.all([
      query(PAYMENTS).limit(1000).find(),
      query(LEDGER).eq("entryType", "PAYMENT").limit(1000).find(),
    ]);
    if (paymentResult.hasNext?.() || ledgerResult.hasNext?.()) {
      return json({ error: "Reconciliation is stopped safely because a register exceeds the 1,000-record review limit. No records were changed." }, 503);
    }
    const findings = reconcilePaymentRecords(paymentResult.items ?? [], ledgerResult.items ?? []);
    return json({ findings, reviewedPayments: paymentResult.items?.length ?? 0, reviewedLedgerEntries: ledgerResult.items?.length ?? 0, asOf: new Date().toISOString() });
  } catch (error) {
    console.error("GET /api/payment-reconciliation failed", error);
    return json({ error: "Unable to review payment reconciliation." }, 500);
  }
};
