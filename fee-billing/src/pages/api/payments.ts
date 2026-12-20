import type { APIRoute } from "astro";
import { auth } from "@wix/essentials";
import { items } from "@wix/data";
import { members } from "@wix/members";
import { mutationRequestError } from "../../server/request-guards.mjs";
import { hasAnyStaffPermission, normalizeStaffRole } from "../../server/roles.mjs";

const STUDENTS = "HmaxStudents";
const PAYMENTS = "HmaxPayments";
const LEDGER = "HmaxFeeLedger";
const STAFF = "HmaxStaffRoles";
const AUDIT = "HmaxAuditLogs";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const amount = (value: unknown) => typeof value === "number" ? value : Number(value);
const date = (value: unknown) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day ? parsed : null;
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
  const result = await query(STAFF).eq("userId", memberId).eq("isActive", true).limit(1).find();
  const staff = result.items?.[0] as any;
  if (!hasAnyStaffPermission(normalizeStaffRole(staff?.role), staff?.assignedPermissions, ["RECORD_PAYMENTS", "MANAGE_PAYMENTS"])) {
    return { ok: false as const, status: 403, error: "You do not have permission to record payments." };
  }
  return { ok: true as const, memberId };
}

export const GET: APIRoute = async () => {
  try {
    const access = await authorize();
    if (!access.ok) return json({ error: access.error }, access.status);
    const query = auth.elevate(items.query);
    const result = await query(PAYMENTS).descending("paymentDate").limit(100).find();
    return json({ payments: (result.items ?? []).map((payment: any) => ({ receiptNo: payment.receiptNo, studentCode: payment.studentCode, studentName: payment.studentName, amount: payment.amount, paymentDate: payment.paymentDate, paymentMode: payment.paymentMode, referenceNo: payment.referenceNo })) });
  } catch (error) {
    console.error("GET payments", error);
    return json({ error: "Unable to load payment records." }, 500);
  }
};

export const POST: APIRoute = async ({ request }) => {
  try {
    const requestError = mutationRequestError(request);
    if (requestError) return json({ error: requestError.error }, requestError.status);
    const access = await authorize();
    if (!access.ok) return json({ error: access.error }, access.status);

    const body = await request.json();
    const requestId = typeof body?.requestId === "string" ? body.requestId.trim().toLowerCase() : "";
    const studentCode = String(body?.studentCode ?? "").trim().toUpperCase();
    const paymentAmount = amount(body?.amount);
    const paymentDate = date(body?.paymentDate);
    const paymentMode = String(body?.paymentMode ?? "").trim();
    const referenceNo = String(body?.referenceNo ?? "").trim().slice(0, 80);
    const notes = String(body?.notes ?? "").trim().slice(0, 500);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(requestId)) return json({ error: "Payment request is missing its retry key. Refresh the page and try again." }, 400);
    if (!studentCode || !paymentDate || !paymentMode || !["Cash", "UPI", "Bank Transfer", "Cheque", "Other"].includes(paymentMode) || !Number.isFinite(paymentAmount) || paymentAmount <= 0 || paymentAmount > 1000000) {
      return json({ error: "Enter a valid student, amount, date and payment mode." }, 400);
    }

    const query = auth.elevate(items.query);
    const studentResult = await query(STUDENTS).eq("studentCode", studentCode).limit(1).find();
    const student = studentResult.items?.[0] as any;
    if (!student) return json({ error: "Student ID was not found." }, 404);
    const receiptDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()).replace(/-/g, "");
    const requestTransactionCode = `PAYREQ-${requestId}`;
    const requestLedgerResult = await query(LEDGER).eq("transactionCode", requestTransactionCode).limit(2).find();
    const requestLedger = requestLedgerResult.items?.[0] as any;
    if (requestLedgerResult.items?.length > 1) return json({ error: "More than one ledger entry uses this retry key. Stop and reconcile before proceeding." }, 409);
    const ledgerDate = requestLedger?.entryDate ? new Date(requestLedger.entryDate) : null;
    if (requestLedger && (String(requestLedger.studentCode) !== studentCode || Number(requestLedger.credit) !== paymentAmount || requestLedger.entryType !== "PAYMENT" || requestLedger.description !== `Fee payment received - ${paymentMode}` || !ledgerDate || Number.isNaN(ledgerDate.getTime()) || ledgerDate.toISOString().slice(0, 10) !== body.paymentDate)) {
      return json({ error: "This retry key already belongs to a different payment. Refresh the page before recording another payment." }, 409);
    }
    const receiptNo = requestLedger?.referenceCode ?? `HMX-RCP-${receiptDate}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const ledgerResult = await query(LEDGER).eq("referenceCode", receiptNo).limit(2).find();
    const ledgerEntry = ledgerResult.items?.[0] as any;
    if (ledgerResult.items?.length > 1) return json({ error: "More than one ledger entry uses this receipt. Stop and reconcile before proceeding." }, 409);
    if (ledgerEntry && ledgerEntry !== requestLedger && (String(ledgerEntry.studentCode) !== studentCode || Number(ledgerEntry.credit) !== paymentAmount || ledgerEntry.entryType !== "PAYMENT")) {
      return json({ error: "The matching ledger entry does not agree with this payment. Stop and reconcile before proceeding." }, 409);
    }

    const insert = auth.elevate(items.insert);
    const now = new Date();
    if (!requestLedger) {
      const history = await query(LEDGER).eq("studentCode", studentCode).limit(1000).find();
      if (history.hasNext?.()) return json({ error: "This student's ledger exceeds the safe review limit. No payment was recorded; arrange a full ledger review before retrying." }, 503);
      const balance = (history.items ?? []).reduce((sum: number, item: any) => sum + (Number(item.debit) || 0) - (Number(item.credit) || 0), 0) - paymentAmount;
      await insert(LEDGER, { transactionCode: requestTransactionCode, studentCode, studentName: String(student.fullName ?? ""), billingMonth: paymentDate.toISOString().slice(0, 7), entryDate: paymentDate, entryType: "PAYMENT", description: `Fee payment received - ${paymentMode}`, debit: 0, credit: paymentAmount, balanceAfter: balance, referenceCode: receiptNo, createdBy: access.memberId, notes });
    }
    const paymentResult = await query(PAYMENTS).eq("receiptNo", receiptNo).limit(2).find();
    const existingPayment = paymentResult.items?.[0] as any;
    if (paymentResult.items?.length > 1) return json({ error: "More than one payment uses this receipt number. Stop and reconcile before proceeding." }, 409);
    if (existingPayment && (String(existingPayment.studentCode) !== studentCode || Number(existingPayment.amount) !== paymentAmount || existingPayment.paymentMode !== paymentMode)) {
      return json({ error: "The matching payment record does not agree with this request. Stop and reconcile before proceeding." }, 409);
    }
    if (!existingPayment) await insert(PAYMENTS, { receiptNo, studentCode, studentName: String(student.fullName ?? ""), amount: paymentAmount, paymentDate, paymentMode, referenceNo, receivedBy: access.memberId, notes });
    const auditResult = await query(AUDIT).eq("eventCode", `PAYMENT-${receiptNo}`).limit(1).find();
    if (!auditResult.items?.length) {
      await insert(AUDIT, { eventCode: `PAYMENT-${receiptNo}`, eventType: "PAYMENT_RECORDED", recordType: PAYMENTS, recordId: receiptNo, studentCode, performedBy: access.memberId, eventDate: now, details: JSON.stringify({ amount: paymentAmount, paymentMode, recovered: Boolean(requestLedger || existingPayment) }) });
    }
    return json({ receiptNo, studentCode, studentName: String(student.fullName ?? ""), amount: paymentAmount, paymentDate: paymentDate.toISOString(), paymentMode, referenceNo, recovered: Boolean(requestLedger || existingPayment) }, requestLedger || existingPayment ? 200 : 201);
  } catch (error) {
    console.error("POST payments", error);
    return json({ error: "Payment processing did not finish. Retry the same form submission; its retry key will resume any saved steps." }, 500);
  }
};
