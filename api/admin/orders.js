import { list, get } from "@vercel/blob";
import { requireAdmin, send } from "../../lib/server.js";

export default async function handler(req,res) {
  if (req.method !== "GET") return send(res,405,{success:false,error:"Method not allowed"});
  if (!requireAdmin(req,res)) return;
  try {
    const {blobs} = await list({prefix:"orders/"});
    const orders = [];
    for (const blob of blobs) {
      const file = await get(blob.pathname,{access:"private"});
      if (!file) continue;
      try {
        const order = JSON.parse(await new Response(file.stream).text());
        orders.push({...order,proof_url:"/api/admin/proof?path="+encodeURIComponent(order.proof_path)});
      } catch {}
    }
    orders.sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
    return send(res,200,{success:true,orders});
  } catch(error) {
    console.error("admin-orders",error);
    return send(res,500,{success:false,error:"تعذر تحميل الطلبات من التخزين"});
  }
}
