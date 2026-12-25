import type { APIRoute } from "astro";
import { auth } from "@wix/essentials";
import { items } from "@wix/data";
import { members } from "@wix/members";
import { mutationRequestError } from "../../server/request-guards.mjs";
import { hasAnyStaffPermission, normalizeStaffRole } from "../../server/roles.mjs";
import { parseStudentOffset, STUDENT_MAX_OFFSET, STUDENT_PAGE_SIZE } from "../../server/student-pagination.mjs";
import { resolveBillingSettings } from "../../server/billing-settings.mjs";
import { currentIndiaBillingMonth, resolveStudentMonthlyFee } from "../../server/fee-policy.mjs";

const STUDENTS = "HmaxStudents";
const STAFF = "HmaxStaffRoles";
const AUDIT = "HmaxAuditLogs";

type StaffRole = { userId?: string; role?: string; isActive?: boolean; assignedPermissions?: string[] };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

async function requirePermission(required: string[]) {
  let memberId: string | undefined;
  try {
    const current = await members.getCurrentMember();
    // Wix member SDK versions may return the member nested or as the entity itself;
    // the REST identity uses "id" while Wix Data SDK commonly exposes "_id".
    const identity = (current as any)?.member ?? current;
    memberId = identity?._id ?? identity?.id;
  } catch {
    return { ok: false as const, status: 401, message: "Please sign in first." };
  }
  if (!memberId) return { ok: false as const, status: 401, message: "Please sign in first." };

  // Staff access is checked against the private role collection on every request.
  const elevatedQuery = auth.elevate(items.query);
  const result = await elevatedQuery(STAFF)
    .eq("userId", memberId)
    .eq("isActive", true)
    .limit(1)
    .find();

  const staff = (result.items?.[0] ?? null) as StaffRole | null;
  const role = normalizeStaffRole(staff?.role);
  if (!staff || !hasAnyStaffPermission(role, staff.assignedPermissions, required)) {
    return { ok: false as const, status: 403, message: "You do not have permission to manage students." };
  }
  return { ok: true as const, memberId, role };
}

async function generateStudentCode(): Promise<string> {
  // Random suffix avoids sequential-ID collisions when two admissions happen concurrently.
  for (let attempt = 0; attempt < 5; attempt++) {
    const suffix = crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
    const code = `HMX-${new Date().getFullYear()}-${suffix}`;
    const query = auth.elevate(items.query);
    const existing = await query(STUDENTS).eq("studentCode", code).limit(1).find();
    if (!existing.items?.length) return code;
  }
  throw new Error("A unique Student ID could not be generated. Please try again.");
}

function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function validDate(value: unknown): Date | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date;
}

export const GET: APIRoute = async ({ url }) => {
  try {
    const access = await requirePermission(["VIEW_STUDENTS"]);
    if (!access.ok) return json({ error: access.message }, access.status);

    const elevatedQuery = auth.elevate(items.query);
    const offset = parseStudentOffset(url.searchParams.get("offset"));
    if (url.searchParams.has("offset") && Number(url.searchParams.get("offset")) > STUDENT_MAX_OFFSET) {
      return json({ error: "Student register page is beyond the safe navigation limit." }, 400);
    }
    const [result, settingsResult] = await Promise.all([
      elevatedQuery(STUDENTS).descending("_createdDate").skip(offset).limit(STUDENT_PAGE_SIZE).find(),
      elevatedQuery("HmaxSystemSettings").limit(100).find(),
    ]);
    const settings = settingsResult.hasNext?.() ? null : resolveBillingSettings((settingsResult.items ?? []).map((item: any) => ({ settingKey: item.settingKey, settingValue: item.settingValue })));
    const billingMonth = currentIndiaBillingMonth();

    const students = (result.items ?? []).map((item: Record<string, unknown>) => ({
      _id: item._id,
      studentCode: item.studentCode,
      fullName: item.fullName,
      className: item.className,
      batchName: item.batchName,
      phone: item.phone,
      guardianPhone: item.guardianPhone,
      monthlyFee: item.monthlyFee,
      currentMonthlyFee: settings ? resolveStudentMonthlyFee(item, billingMonth, settings) : null,
      billingStatus: item.billingStatus,
      accountStatus: item.accountStatus,
      joinedOn: item.joinedOn,
    }));
    const hasNext = result.hasNext?.() ?? false;
    return json({ students, offset, hasNext, nextOffset: hasNext && offset < STUDENT_MAX_OFFSET ? offset + STUDENT_PAGE_SIZE : null });
  } catch (error) {
    console.error("GET /api/students failed", error);
    return json({ error: "Unable to load student records. Please try again." }, 500);
  }
};

export const POST: APIRoute = async ({ request }) => {
  try {
    const requestError = mutationRequestError(request);
    if (requestError) return json({ error: requestError.error }, requestError.status);
    const access = await requirePermission(["MANAGE_STUDENTS"]);
    if (!access.ok) return json({ error: access.message }, access.status);

    const body = await request.json();
    const studentCode = await generateStudentCode();
    const fullName = cleanText(body?.fullName, 100);
    const className = cleanText(body?.className, 40);
    const batchName = cleanText(body?.batchName, 80);
    const phone = cleanText(body?.phone, 20);
    const guardianPhone = cleanText(body?.guardianPhone, 20);
    const notes = cleanText(body?.notes, 1000);
    const monthlyFee = Number(body?.monthlyFee);
    const billingStartDate = validDate(body?.billingStartDate);
    const joinedOnInput = cleanText(body?.joinedOn, 10);
    const joinedOn = joinedOnInput ? validDate(joinedOnInput) : new Date();
    if (!joinedOn) return json({ error: "Choose a valid admission date." }, 400);

    if (!fullName || !className) {
      return json({ error: "Full name and class are required." }, 400);
    }
    if (!Number.isFinite(monthlyFee) || monthlyFee < 0 || monthlyFee > 100000) {
      return json({ error: "Enter a valid monthly fee between ₹0 and ₹1,00,000." }, 400);
    }
    if (!billingStartDate) return json({ error: "Choose a valid billing start date." }, 400);
    if (phone && !/^[+0-9() -]{7,20}$/.test(phone)) return json({ error: "Enter a valid student phone number." }, 400);
    if (guardianPhone && !/^[+0-9() -]{7,20}$/.test(guardianPhone)) return json({ error: "Enter a valid guardian phone number." }, 400);

    const elevatedQuery = auth.elevate(items.query);
    const duplicate = await elevatedQuery(STUDENTS).eq("studentCode", studentCode).limit(1).find();
    if (duplicate.items?.length) return json({ error: "This Student ID is already registered." }, 409);

    const elevatedInsert = auth.elevate(items.insert);
    const student = await elevatedInsert(STUDENTS, {
      studentCode,
      fullName,
      className,
      batchName,
      phone,
      guardianPhone,
      monthlyFee,
      billingStartDate,
      billingStatus: "ACTIVE",
      accountStatus: "ACTIVE",
      joinedOn,
      notes,
    });

    // Every master-record creation is paired with an immutable audit entry.
    await elevatedInsert(AUDIT, {
      eventCode: `STUDENT-CREATE-${student._id}`,
      eventType: "STUDENT_CREATED",
      recordType: "HmaxStudents",
      recordId: student._id,
      studentCode,
      performedBy: access.memberId,
      eventDate: new Date(),
      details: JSON.stringify({ fullName, className, monthlyFee }),
    });

    return json({
      student: {
        _id: student._id,
        studentCode,
        fullName,
        className,
        batchName,
        phone,
        guardianPhone,
        monthlyFee,
        billingStatus: "ACTIVE",
        accountStatus: "ACTIVE",
        joinedOn: joinedOn.toISOString(),
      },
    }, 201);
  } catch (error) {
    console.error("POST /api/students failed", error);
    return json({ error: "Student could not be saved. Check the records and try again." }, 500);
  }
};
