import { put, get } from "@vercel/blob";
import { readBody, requireAdmin, send } from "../../lib/server.js";

const allowed = new Set(["approved","rejected","reupload","confirmation"]);
const labels = {approved:"تم التأكيد",rejected:"مرفوض",reupload:"مطلوب إعادة رفع الإثبات",confirmation:"مطلوب إعادة التأكيد"};
export default async function handler(req,res) {
  if (req.method !== "POST") return send(res,405,{success:false,error:"Method not allowed"});
  if (!requireAdmin(req,res)) return;
  try {
    const body=await readBody(req);
    const id=String(body.id||"");
    const status=String(body.status||"");
    if (!/^[a-f0-9-]{36}$/i.test(id) || !allowed.has(status)) return send(res,400,{success:false,error:"بيانات التحديث غير صالحة"});
    const pathname="orders/"+id+".json";
    const current=await get(pathname,{access:"private"});
    if (!current) return send(res,404,{success:false,error:"الطلب غير موجود"});
    const order=JSON.parse(await new Response(current.stream).text());
    order.status=status;
    order.status_label=labels[status];
    order.updated_at=new Date().toISOString();
    await put(pathname,JSON.stringify(order),{access:"private",allowOverwrite:true,contentType:"application/json"});
    return send(res,200,{success:true,status_label:labels[status]});
  } catch(error) {
    console.error("admin-update",error);
    return send(res,500,{success:false,error:"تعذر تحديث حالة الطلب"});
  }
}
