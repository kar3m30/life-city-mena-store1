import crypto from "node:crypto";
import { put, get } from "@vercel/blob";
import { readBody, requireAdmin, isOwner, hashPassword, send } from "../../lib/server.js";
const PATH="admin/admins.json";
async function load(){try{const f=await get(PATH,{access:"private"});return f?JSON.parse(await new Response(f.stream).text()):[];}catch{return [];}}
async function save(items){await put(PATH,JSON.stringify(items),{access:"private",addRandomSuffix:false,allowOverwrite:true,contentType:"application/json"});}
export default async function handler(req,res){
 if(!requireAdmin(req,res))return;
 if(!isOwner(req))return send(res,403,{success:false,error:"هذه الخاصية متاحة للإدارة الكاملة فقط"});
 try{
  if(req.method==="GET"){const admins=await load();return send(res,200,{success:true,admins:admins.map(({id,username,permissions,active,created_at})=>({id,username,permissions,active,created_at}))});}
  if(req.method!=="POST")return send(res,405,{success:false,error:"Method not allowed"});
  const body=await readBody(req),items=await load(),action=String(body.action||"");
  if(action==="add"){
   const username=String(body.username||"").trim(),password=String(body.password||""),permissions=Array.isArray(body.permissions)?body.permissions.filter(x=>["view_orders","update_orders"].includes(x)):[];
   if(!/^[A-Za-z0-9_.-]{3,40}$/.test(username))return send(res,400,{success:false,error:"اسم المستخدم يجب أن يكون 3 إلى 40 حرفاً إنجليزياً أو رقماً"});
   if(password.length<8||password.length>128)return send(res,400,{success:false,error:"كلمة المرور يجب ألا تقل عن 8 خانات"});
   if(items.some(a=>a.username.toLowerCase()===username.toLowerCase())||username.toLowerCase()===String(process.env.ADMIN_USERNAME).toLowerCase())return send(res,409,{success:false,error:"اسم المستخدم مستخدم بالفعل"});
   const p=hashPassword(password);items.push({id:crypto.randomUUID(),username,password:p,permissions:permissions.length?permissions:["view_orders"],active:true,created_at:new Date().toISOString()});await save(items);return send(res,200,{success:true});
  }
  if(action==="delete"){const id=String(body.id||""),next=items.filter(a=>a.id!==id);if(next.length===items.length)return send(res,404,{success:false,error:"الإداري غير موجود"});await save(next);return send(res,200,{success:true});}
  return send(res,400,{success:false,error:"إجراء غير معروف"});
 }catch(error){console.error("manage-admins",error);return send(res,500,{success:false,error:"تعذر حفظ حسابات الإداريين في التخزين"});}
}