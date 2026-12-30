import { get, list, put } from "@vercel/blob";
import crypto from "node:crypto";
import { readBody, send } from "../lib/server.js";

const labels={pending:"طلبك قيد المراجعة",approved:"تم تأكيد طلبك بنجاح",rejected:"تم رفض الطلب",reupload:"يرجى إعادة رفع إثبات الدفع",confirmation:"يرجى إعادة تأكيد الطلب"};

async function findOrder(code){
  const {blobs}=await list({prefix:"orders/"});
  for(const blob of blobs){
    const file=await get(blob.pathname,{access:"private"});
    if(!file)continue;
    try{const order=JSON.parse(await new Response(file.stream).text());if(order.order_code===code)return {order,pathname:blob.pathname};}catch{}
  }
  return null;
}
export default async function handler(req,res){
  try{
    if(req.method==="GET"){
      const code=String(req.query?.code||"").trim(),serverId=String(req.query?.server_id||"").trim();
      if(!code||!serverId)return send(res,400,{success:false,error:"بيانات الطلب غير مكتملة"});
      const found=await findOrder(code);
      if(!found||found.order.server_id!==serverId)return send(res,404,{success:false,error:"لم يتم العثور على الطلب"});
      const o=found.order;
      return send(res,200,{success:true,order:{code:o.order_code,status:o.status||"pending",status_label:labels[o.status]||"طلبك قيد المراجعة",updated_at:o.updated_at||o.created_at,can_reupload:o.status==="reupload",can_confirm:o.status==="confirmation"}});
    }
    if(req.method==="POST"){
      const body=await readBody(req),code=String(body.code||"").trim(),serverId=String(body.server_id||"").trim(),action=String(body.action||"");
      if(!code||!serverId)return send(res,400,{success:false,error:"بيانات الطلب غير مكتملة"});
      const found=await findOrder(code);
      if(!found||found.order.server_id!==serverId)return send(res,404,{success:false,error:"لم يتم العثور على الطلب"});
      const order=found.order;
      if(action==="confirm"){
        if(order.status!=="confirmation")return send(res,409,{success:false,error:"هذا الطلب لا يحتاج إلى إعادة تأكيد"});
        order.status="pending";order.status_label=labels.pending;order.updated_at=new Date().toISOString();
      }else if(action==="reupload"){
        if(order.status!=="reupload")return send(res,409,{success:false,error:"إعادة رفع الإثبات غير مطلوبة حالياً"});
        const proof=body.proof||{},mime=String(proof.mime||""),base64=String(proof.data||"");
        if(!["image/jpeg","image/png","image/webp"].includes(mime)||!/^[A-Za-z0-9+/]+={0,2}$/.test(base64))return send(res,400,{success:false,error:"ارفع صورة JPG أو PNG أو WEBP صحيحة"});
        const bytes=Buffer.from(base64,"base64");
        if(!bytes.length||bytes.length>2*1024*1024)return send(res,400,{success:false,error:"حجم صورة الإثبات يجب ألا يتجاوز 2 ميجابايت"});
        const ext=mime==="image/jpeg"?"jpg":mime==="image/png"?"png":"webp";
        const proofPath="proofs/"+crypto.randomUUID()+"."+ext;
        await put(proofPath,bytes,{access:"private",addRandomSuffix:false,contentType:mime});
        order.proof_path=proofPath;order.status="pending";order.status_label=labels.pending;order.updated_at=new Date().toISOString();
      }else return send(res,400,{success:false,error:"الإجراء غير صالح"});
      await put(found.pathname,JSON.stringify(order),{access:"private",allowOverwrite:true,contentType:"application/json"});
      return send(res,200,{success:true,status:order.status,status_label:labels[order.status]});
    }
    return send(res,405,{success:false,error:"Method not allowed"});
  }catch(error){console.error("customer-order-status",error);return send(res,500,{success:false,error:"تعذر تحديث الطلب حالياً"});}
}