import { get } from "@vercel/blob";
import { isAdmin, send } from "../../lib/server.js";

export default async function handler(req,res) {
  if (req.method !== "GET") return send(res,405,{success:false,error:"Method not allowed"});
  if (!isAdmin(req)) return send(res,401,{success:false,error:"غير مصرح"});
  const pathname = String(req.query?.path || "");
  if (!/^proofs\/[a-f0-9-]+\.(jpg|png|webp)$/i.test(pathname)) return send(res,400,{success:false,error:"مسار غير صالح"});
  try {
    const file = await get(pathname,{access:"private"});
    if (!file) return send(res,404,{success:false,error:"الصورة غير موجودة"});
    res.statusCode=200;
    res.setHeader("Content-Type",file.blob.contentType || "application/octet-stream");
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Cache-Control","private, no-store");
    return res.end(Buffer.from(await new Response(file.stream).arrayBuffer()));
  } catch(error) { return send(res,500,{success:false,error:"تعذر فتح صورة الإثبات"}); }
}
