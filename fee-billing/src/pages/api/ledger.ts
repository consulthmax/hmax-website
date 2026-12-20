import type { APIRoute } from "astro";
import { auth } from "@wix/essentials";
import { items } from "@wix/data";
import { members } from "@wix/members";
import { hasAnyStaffPermission, normalizeStaffRole } from "../../server/roles.mjs";

const STAFF="HmaxStaffRoles", STUDENTS="HmaxStudents", LEDGER="HmaxFeeLedger";
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","Vary":"Cookie"}});
const amount=(v:unknown)=>{const n=typeof v==="number"?v:Number(v);return Number.isFinite(n)?n:0;};
async function authorize(){
 let id:string|undefined;
 try{const c=await members.getCurrentMember(),m=(c as any)?.member??c;id=m?._id??m?.id;}catch{return{ok:false as const,status:401,error:"Please sign in first."};}
 if(!id)return{ok:false as const,status:401,error:"Please sign in first."};
 const q=auth.elevate(items.query),r=await q(STAFF).eq("userId",id).eq("isActive",true).limit(1).find();
 const staff=r.items?.[0] as any, role=normalizeStaffRole(staff?.role);
 if(!hasAnyStaffPermission(role,staff?.assignedPermissions,["VIEW_LEDGER","MANAGE_PAYMENTS","MANAGE_BILLING"]))return{ok:false as const,status:403,error:"You do not have permission to view fee ledgers."};
 return{ok:true as const};
}
export const GET:APIRoute=async({url})=>{
 try{
  const a=await authorize();if(!a.ok)return json({error:a.error},a.status);
  const studentCode=(url.searchParams.get("studentCode")??"").trim().toUpperCase();
  if(!studentCode)return json({error:"Select a student to view the fee ledger."},400);
  const q=auth.elevate(items.query);
  const [studentResult,ledgerResult]=await Promise.all([
   q(STUDENTS).eq("studentCode",studentCode).limit(1).find(),
   q(LEDGER).eq("studentCode",studentCode).ascending("entryDate").limit(1000).find()
  ]);
  const student=studentResult.items?.[0] as any;
  if(!student)return json({error:"Student ID was not found."},404);
  if(ledgerResult.hasNext?.())return json({error:"This student's ledger exceeds 1,000 entries. Export/pagination must be enabled before showing a partial balance."},503);
  let balance=0,totalBilled=0,totalPaid=0;
  const entries=(ledgerResult.items??[]).map((row:any)=>{
   const debit=amount(row.debit),credit=amount(row.credit);
   balance+=debit-credit;
   if(String(row.entryType??"")==="FEE_CHARGE")totalBilled+=debit;
   if(String(row.entryType??"")==="PAYMENT")totalPaid+=credit;
   return{transactionCode:row.transactionCode,billingMonth:row.billingMonth,entryDate:row.entryDate,entryType:row.entryType,description:row.description,debit,credit,balanceAfter:balance,referenceCode:row.referenceCode};
  });
  return json({student:{studentCode:student.studentCode,fullName:student.fullName,className:student.className,batchName:student.batchName,accountStatus:student.accountStatus,billingStatus:student.billingStatus,monthlyFee:student.monthlyFee},summary:{totalBilled,totalPaid,outstanding:balance,entryCount:entries.length},entries:entries.reverse(),asOf:new Date().toISOString()});
 }catch(e){console.error("GET /api/ledger failed",e);return json({error:"Unable to load this student's fee ledger."},500);}
};
