import { get } from "@vercel/blob";
import { makeSession, cookieHeader, readBody, send, verifyPassword } from "../../lib/server.js";
async function admins(){try{const f=await get("admin/admins.json",{access:"private"});return f?JSON.parse(await new Response(f.stream).text()):[];}catch{return [];}}
export default async function handler(req,res){
 if(req.method!=="POST")return send(res,405,{success:false,error:"Method not allowed"});
 try{
  if(!process.env.ADMIN_USERNAME||!process.env.ADMIN_PASSWORD||!process.env.ADMIN_SESSION_SECRET||process.env.ADMIN_SESSION_SECRET.length<32)return send(res,503,{success:false,error:"إعدادات الإدارة غير مكتملة في Vercel"});
  const body=await readBody(req),username=String(body.username||"").trim(),password=String(body.password||"");
  let session;
  if(username===process.env.ADMIN_USERNAME&&password===process.env.ADMIN_PASSWORD)session=makeSession(username,"owner");
  else{
   const account=(await admins()).find(a=>a.username.toLowerCase()===username.toLowerCase()&&a.active!==false);
   if(!account||!verifyPassword(password,account.password))return send(res,401,{success:false,error:"اسم المستخدم أو كلمة المرور غير صحيحة"});
   session=makeSession(account.username,"staff",account.permissions||["view_orders"]);
  }
  res.setHeader("Set-Cookie",cookieHeader(session,8*60*60));return send(res,200,{success:true});
 }catch(error){return send(res,500,{success:false,error:error.message||"تعذر تسجيل الدخول"});}
}