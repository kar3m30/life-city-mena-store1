import { makeSession, cookieHeader, readBody, send } from "../../lib/server.js";

export default async function handler(req,res) {
  if (req.method !== "POST") return send(res,405,{success:false,error:"Method not allowed"});
  try {
    if (!process.env.ADMIN_USERNAME || !process.env.ADMIN_PASSWORD || !process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_SESSION_SECRET.length < 32) {
      return send(res,503,{success:false,error:"إعدادات الإدارة غير مكتملة في Vercel"});
    }
    const body = await readBody(req);
    if (String(body.username || "") !== process.env.ADMIN_USERNAME || String(body.password || "") !== process.env.ADMIN_PASSWORD) {
      return send(res,401,{success:false,error:"اسم المستخدم أو كلمة المرور غير صحيحة"});
    }
    const session = makeSession(process.env.ADMIN_USERNAME);
    res.setHeader("Set-Cookie",cookieHeader(session,8*60*60));
    return send(res,200,{success:true});
  } catch(error) { return send(res,500,{success:false,error:error.message || "تعذر تسجيل الدخول"}); }
}
