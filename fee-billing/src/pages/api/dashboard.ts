import type { APIRoute } from "astro";
import { auth } from "@wix/essentials";
import { items } from "@wix/data";
import { members } from "@wix/members";
import { hasAnyStaffPermission, normalizeStaffRole } from "../../server/roles.mjs";

const STAFF = "HmaxStaffRoles";
const STUDENTS = "HmaxStudents";
const LEDGER = "HmaxFeeLedger";
const PAYMENTS = "HmaxPayments";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Vary": "Cookie",
    },
  });

const amount = (value: unknown) => {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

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
  const roleResult = await query(STAFF).eq("userId", memberId).eq("isActive", true).limit(1).find();
  const staff = roleResult.items?.[0] as any;
  const role = normalizeStaffRole(staff?.role);
  if (!hasAnyStaffPermission(role, staff?.assignedPermissions, ["VIEW_REPORTS"])) {
    return { ok: false as const, status: 403, error: "You do not have permission to view financial dashboard data." };
  }
  return { ok: true as const, memberId, role };
}

export const GET: APIRoute = async () => {
  try {
    const access = await authorize();
    if (!access.ok) return json({ error: access.error }, access.status);

    const query = auth.elevate(items.query);
    const [studentResult, ledgerResult, paymentResult] = await Promise.all([
      query(STUDENTS).limit(1000).find(),
      query(LEDGER).limit(1000).find(),
      query(PAYMENTS).limit(1000).find(),
    ]);

    // Never show partial totals as if they were complete.
    if (studentResult.hasNext?.() || ledgerResult.hasNext?.() || paymentResult.hasNext?.()) {
      return json({ error: "Dashboard totals exceed the safe 1,000-record preview limit. Use the detailed registers until dashboard pagination is enabled." }, 503);
    }

    const students = studentResult.items ?? [];
    const ledger = ledgerResult.items ?? [];
    const payments = paymentResult.items ?? [];
    const feesBilled = ledger.reduce((sum: number, row: any) =>
      sum + (String(row.entryType ?? "") === "FEE_CHARGE" ? amount(row.debit) : 0), 0);
    const outstanding = ledger.reduce((sum: number, row: any) =>
      sum + amount(row.debit) - amount(row.credit), 0);
    const paymentsReceived = payments.reduce((sum: number, row: any) => sum + amount(row.amount), 0);

    return json({
      registeredStudents: students.length,
      activeStudents: students.filter((student: any) => String(student.accountStatus ?? "").toUpperCase() === "ACTIVE").length,
      feesBilled,
      paymentsReceived,
      outstandingDues: outstanding,
      currency: "INR",
      asOf: new Date().toISOString(),
    });
  } catch (error) {
    console.error("GET /api/dashboard failed", error);
    return json({ error: "Unable to load verified dashboard totals." }, 500);
  }
};
