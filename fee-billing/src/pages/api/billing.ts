import type { APIRoute } from "astro";
import { auth } from "@wix/essentials";
import { items } from "@wix/data";
import { members } from "@wix/members";
import { mutationRequestError } from "../../server/request-guards.mjs";
import { hasAnyStaffPermission, normalizeStaffRole } from "../../server/roles.mjs";
import { resolveBillingSettings } from "../../server/billing-settings.mjs";
import { resolveStudentMonthlyFee } from "../../server/fee-policy.mjs";

const STUDENTS="HmaxStudents", LEDGER="HmaxFeeLedger", RUNS="HmaxBillingRuns", STAFF="HmaxStaffRoles", AUDIT="HmaxAuditLogs";
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
async function requireAdmin(){
 let memberId:string|undefined;
 try{const current=await members.getCurrentMember();const identity=(current as any)?.member??current;memberId=identity?._id??identity?.id;}catch{return{ok:false as const,status:401,message:"Please sign in first."};}
 if(!memberId)return{ok:false as const,status:401,message:"Please sign in first."};
 const query=auth.elevate(items.query);
 const found=await query(STAFF).eq("userId",memberId).eq("isActive",true).limit(1).find();
 const staff=found.items?.[0] as any, role=normalizeStaffRole(staff?.role);
 if(!hasAnyStaffPermission(role,staff?.assignedPermissions,["MANAGE_BILLING"]))return{ok:false as const,status:403,message:"You do not have permission to run monthly billing."};
 return{ok:true as const,memberId};
}
const monthValid=(s:unknown):s is string=>typeof s==="string"&&/^20\d{2}-(0[1-9]|1[0-2])$/.test(s);
const num=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)?v:Number(v)||0;
export const GET:APIRoute=async()=>{
 try{
  const access=await requireAdmin();if(!access.ok)return json({error:access.message},access.status);
  const query=auth.elevate(items.query);
  const result=await query(RUNS).descending("runDate").limit(24).find();
  const runs=(result.items??[]).map((x:any)=>({billingMonth:x.billingMonth,runDate:x.runDate,studentsProcessed:x.studentsProcessed,totalBilled:x.totalBilled,runStatus:x.runStatus}));
  return json({runs});
 }catch(e){console.error("GET /api/billing",e);return json({error:"Unable to load billing history."},500);}
};
export const POST:APIRoute=async({request})=>{
 try{
  const requestError=mutationRequestError(request);if(requestError)return json({error:requestError.error},requestError.status);
  const access=await requireAdmin();if(!access.ok)return json({error:access.message},access.status);
  const body=await request.json();const billingMonth=body?.billingMonth;
  if(!monthValid(billingMonth))return json({error:"Choose a valid billing month."},400);
  const indiaParts=new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit"}).formatToParts(new Date());
  const currentIndiaMonth=indiaParts.find(part=>part.type==="year")!.value+"-"+indiaParts.find(part=>part.type==="month")!.value;
  if(billingMonth>currentIndiaMonth)return json({error:"Future-month billing is blocked. You can generate a bill only for the current or a past month."},400);
  const [year,month]=billingMonth.split("-").map(Number);
  const start=new Date(Date.UTC(year,month-1,1));const end=new Date(Date.UTC(year,month,0,23,59,59,999));
  const query=auth.elevate(items.query);
  const settingsResult=await query("HmaxSystemSettings").limit(100).find();
  if(settingsResult.hasNext?.())return json({error:"Billing settings exceed the safe review limit."},503);
  const policy=resolveBillingSettings((settingsResult.items??[]).map((item:any)=>({settingKey:item.settingKey,settingValue:item.settingValue})));
  if(!policy)return json({error:"The approved monthly fee policy is unavailable. No bills were created."},503);
  const existingRun=await query(RUNS).eq("billingMonth",billingMonth).limit(1).find();
  if(existingRun.items?.length)return json({error:"A billing run record already exists for "+billingMonth+". Review the run history before retrying; duplicate runs are blocked."},409);

  const studentResult=await query(STUDENTS).eq("accountStatus","ACTIVE").eq("billingStatus","ACTIVE").le("billingStartDate",end).limit(1000).find();
  // Refuse to bill a partial cohort: the first 1,000 records are not necessarily the full register.
  if(studentResult.hasNext?.())return json({error:"More than 1,000 eligible students were found. Billing is stopped safely until full pagination is enabled."},503);
  const students=(studentResult.items??[]) as any[];
  // Validate the complete cohort before writing the first ledger entry.
  const prepared=students.map(student=>{
   const studentCode=String(student.studentCode??"").trim();
   const fee=resolveStudentMonthlyFee(student,billingMonth,policy);
   if(!studentCode)throw new Error("An eligible student is missing a Student ID. No bills were created.");
   if(fee===null||fee<0||fee>100000)throw new Error("Invalid monthly fee found for student "+studentCode+". No bills were created.");
   return {student,studentCode,fee,transactionCode:"FEE-"+studentCode+"-"+billingMonth};
  });
  const insert=auth.elevate(items.insert);
  let newBillsCreated=0,totalBilled=0;
  for(const item of prepared){
   const {student,studentCode,fee,transactionCode}=item;
   const already=await query(LEDGER).eq("transactionCode",transactionCode).limit(1).find();
   if(already.items?.length){
    // Recovery after a prior interrupted run: count the existing charge, never create it again.
    totalBilled+=num((already.items[0] as any).debit);
    continue;
   }
   const history=await query(LEDGER).eq("studentCode",studentCode).limit(1000).find();
   if(history.hasNext?.())throw new Error("Student "+studentCode+" has more than 1,000 ledger entries. Billing stopped; review this account before retrying.");
   const balance=(history.items??[]).reduce((sum:any,row:any)=>sum+num(row.debit)-num(row.credit),0)+fee;
   await insert(LEDGER,{
    transactionCode,studentCode,studentName:String(student.fullName??""),billingMonth,
    entryDate:start,entryType:"FEE_CHARGE",description:"Monthly tuition fee - "+billingMonth,
    debit:fee,credit:0,balanceAfter:balance,referenceCode:transactionCode,
    createdBy:access.memberId,notes:"Generated by monthly billing run"
   });
   newBillsCreated++;totalBilled+=fee;
  }
  const runCode="BILL-"+billingMonth.replace("-","");
  await insert(RUNS,{runCode,billingMonth,runDate:new Date(),studentsProcessed:newBillsCreated,totalBilled,runStatus:"COMPLETED",createdBy:access.memberId});
  await insert(AUDIT,{eventCode:"BILLING-"+billingMonth,eventType:"MONTHLY_BILLING_COMPLETED",recordType:RUNS,recordId:runCode,performedBy:access.memberId,eventDate:new Date(),details:JSON.stringify({billingMonth,studentsProcessed:newBillsCreated,totalBilled})});
  return json({billingMonth,studentsProcessed:students.length,newBillsCreated,totalBilled,message:"Billing completed for "+billingMonth+"."},201);
 }catch(e){console.error("POST /api/billing",e);return json({error:e instanceof Error?e.message:"Monthly billing failed. Check the ledger before retrying."},500);}
};
