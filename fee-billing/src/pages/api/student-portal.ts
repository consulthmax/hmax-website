import type { APIRoute } from "astro";
import { auth } from "@wix/essentials";
import { items } from "@wix/data";
import { members } from "@wix/members";
import { canReadOwnStudentRecords, normalizeStudentCode, summarizeStudentBalance } from "../../server/student-portal-core.mjs";
import { resolveBillingSettings } from "../../server/billing-settings.mjs";
import { currentIndiaBillingMonth, resolveStudentMonthlyFee } from "../../server/fee-policy.mjs";

const STAFF = "HmaxStaffRoles";
const STUDENTS = "HmaxStudents";
const LEDGER = "HmaxFeeLedger";
const ATTENDANCE = "HmaxAttendance";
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
      return json({ error: "Please sign in with your student account." }, 401);
    }
    if (!memberId) return json({ error: "Please sign in with your student account." }, 401);

    const query = auth.elevate(items.query);
    const roleResult = await query(STAFF).eq("userId", memberId).eq("isActive", true).limit(2).find();
    if (roleResult.items?.length !== 1) return json({ error: "No active student account is linked to this login." }, 403);
    const roleRecord = roleResult.items[0] as any;
    const studentCode = normalizeStudentCode(roleRecord.studentCode);
    if (!canReadOwnStudentRecords(roleRecord)) {
      return json({ error: "No active student account is linked to this login." }, 403);
    }

    const studentResult = await query(STUDENTS).eq("studentCode", studentCode).eq("accountStatus", "ACTIVE").limit(2).find();
    if (studentResult.items?.length !== 1) return json({ error: "The linked student record is missing or inactive. Ask the H-MAX office to review the account." }, 409);
    const student = studentResult.items[0] as any;
    const [ledgerResult, attendanceResult, settingsResult] = await Promise.all([
      query(LEDGER).eq("studentCode", studentCode).descending("entryDate").limit(1000).find(),
      query(ATTENDANCE).eq("studentCode", studentCode).descending("attendanceDate").limit(1000).find(),
      query("HmaxSystemSettings").limit(100).find(),
    ]);
    if (ledgerResult.hasNext?.() || attendanceResult.hasNext?.()) {
      return json({ error: "This student's history exceeds the safe 1,000-record view limit. Ask the H-MAX office for a full statement." }, 503);
    }
    const ledger = (ledgerResult.items ?? []).map((item: any) => ({
      billingMonth: item.billingMonth,
      entryDate: item.entryDate,
      entryType: item.entryType,
      description: item.description,
      debit: Number(item.debit) || 0,
      credit: Number(item.credit) || 0,
      referenceCode: item.referenceCode,
    }));
    const attendance = (attendanceResult.items ?? []).map((item: any) => ({
      attendanceDate: item.attendanceDate,
      status: item.status,
    }));
    const balance = summarizeStudentBalance(ledger);
    if (balance === null || !Number.isFinite(balance)) return json({ error: "The fee ledger contains an invalid entry and cannot be displayed safely." }, 409);
    const settings = settingsResult.hasNext?.() ? null : resolveBillingSettings((settingsResult.items ?? []).map((item: any) => ({ settingKey: item.settingKey, settingValue: item.settingValue })));
    const currentMonthlyFee = settings ? resolveStudentMonthlyFee(student, currentIndiaBillingMonth(), settings) : null;

    return json({
      student: {
        studentCode,
        fullName: student.fullName,
        className: student.className,
        batchName: student.batchName,
        currentMonthlyFee,
      },
      fee: { balance: Math.max(0, balance), entries: ledger },
      attendance,
      sectionsPending: ["results", "study-material"],
    });
  } catch (error) {
    console.error("GET /api/student-portal failed", error);
    return json({ error: "Unable to load your student records." }, 500);
  }
};
