import type { APIRoute } from "astro";
import { auth } from "@wix/essentials";
import { items } from "@wix/data";
import { members } from "@wix/members";
import { hasAnyStaffPermission, normalizeStaffRole } from "../../server/roles.mjs";
const STAFF="HmaxStaffRoles", PAYMENTS="HmaxPayments";
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","Vary":"Cookie"}});
async function authorize(){
 let id:string|undefined;
 try{const c=await members.getCurrentMember(),m=(c as any)?.member??c;id=m?._id??m?.id;}catch{return{ok:false as const,status:401,error:"Please sign in first."};}
 if(!id)return{ok:false as const,status:401,error:"Please sign in first."};
 const q=auth.elevate(items.query),r=await q(STAFF).eq("userId",id).eq("isActive",true).limit(1).find();
 const staff=r.items?.[0] as any, role=normalizeStaffRole(staff?.role);
 if(!hasAnyStaffPermission(role,staff?.assignedPermissions,["VIEW_LEDGER","MANAGE_PAYMENTS","RECORD_PAYMENTS"]))return{ok:false as const,status:403,error:"You do not have permission to view this receipt."};
 return{ok:true as const};
}
export const GET:APIRoute=async({url})=>{
 try{
  const a=await authorize();if(!a.ok)return json({error:a.error},a.status);
  const receiptNo=(url.searchParams.get("receiptNo")??"").trim().toUpperCase();
  if(!/^HMX-RCP-\d{8}-[A-F0-9]{8}$/.test(receiptNo))return json({error:"Enter a valid receipt number."},400);
  const q=auth.elevate(items.query),r=await q(PAYMENTS).eq("receiptNo",receiptNo).limit(2).find();
  if(r.items?.length>1)return json({error:"More than one payment record uses this receipt number. Stop and reconcile before printing."},409);
  const p=r.items?.[0] as any;
  if(!p)return json({error:"Receipt not found."},404);
  return json({receiptNo:p.receiptNo,studentCode:p.studentCode,studentName:p.studentName,amount:p.amount,paymentDate:p.paymentDate,paymentMode:p.paymentMode,referenceNo:p.referenceNo,receivedBy:p.receivedBy,notes:p.notes});
 }catch(e){console.error("GET /api/receipt",e);return json({error:"Unable to load this receipt."},500);}
};
