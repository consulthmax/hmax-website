import type { APIRoute } from "astro";
import { members } from "@wix/members";

const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","Vary":"Cookie"}});
// Returns only the current visitor's own Wix Member ID. No elevated data access.
export const GET:APIRoute=async()=>{
  try{
    const current=await members.getCurrentMember();
    const member=(current as any)?.member??current;
    const memberId=member?._id??member?.id;
    if(!memberId)return json({error:"Please sign in with your Wix site member account first."},401);
    return json({memberId:String(memberId)});
  }catch(error){
    console.error("GET /api/me failed",error);
    return json({error:"Unable to identify the signed-in member. Please sign in again."},401);
  }
};
