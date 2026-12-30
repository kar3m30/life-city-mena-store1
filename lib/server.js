import crypto from "node:crypto";

export function send(res, status, data, headers = {}) {
  res.statusCode = status;
  for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(data));
}
export function readBody(req) {
  if (req.body && typeof req.body === "object") return Promise.resolve(req.body);
  if (typeof req.body === "string" && req.body) { try { return Promise.resolve(JSON.parse(req.body)); } catch { return Promise.reject(new Error("بيانات الطلب غير صالحة")); } }
  return new Promise((resolve, reject) => { let data=""; req.on("data",chunk=>{data+=chunk;if(data.length>5500000){reject(new Error("حجم الطلب كبير جداً"));req.destroy();}}); req.on("end",()=>{try{resolve(JSON.parse(data||"{}"));}catch{reject(new Error("بيانات الطلب غير صالحة"));}}); req.on("error",reject); });
}
function safeEqual(a,b){const aa=Buffer.from(String(a));const bb=Buffer.from(String(b));return aa.length===bb.length&&crypto.timingSafeEqual(aa,bb);}
export function hashPassword(password,salt=crypto.randomBytes(16).toString("hex")) { return {salt,hash:crypto.scryptSync(String(password),salt,64).toString("hex")}; }
export function verifyPassword(password,record){try{return safeEqual(hashPassword(password,record.salt).hash,record.hash);}catch{return false;}}
export function makeSession(username,role="owner",permissions=["view_orders","update_orders","manage_admins"]) {
 const secret=process.env.ADMIN_SESSION_SECRET;if(!secret||secret.length<32)throw new Error("ADMIN_SESSION_SECRET غير مضبوط");
 const payload=Buffer.from(JSON.stringify({username,role,permissions,exp:Date.now()+8*60*60*1000})).toString("base64url");
 return payload+"."+crypto.createHmac("sha256",secret).update(payload).digest("base64url");
}
export function sessionData(req) {
 try { const secret=process.env.ADMIN_SESSION_SECRET;if(!secret||secret.length<32)return null;const raw=req.headers.cookie||"";const token=raw.split(";").map(x=>x.trim()).find(x=>x.startsWith("lc_admin="))?.slice(9);if(!token)return null;const [payload,signature]=token.split(".");if(!payload||!signature)return null;const expected=crypto.createHmac("sha256",secret).update(payload).digest("base64url");if(!safeEqual(signature,expected))return null;const data=JSON.parse(Buffer.from(payload,"base64url").toString("utf8"));return Number(data.exp)>Date.now()?data:null;}catch{return null;}
}
export function isAdmin(req){return !!sessionData(req);}
export function isOwner(req){const data=sessionData(req);return !!data&&data.role==="owner"&&data.username===process.env.ADMIN_USERNAME;}
export function hasPermission(req,permission){const data=sessionData(req);return !!data&&(data.role==="owner"||Array.isArray(data.permissions)&&data.permissions.includes(permission));}
export function cookieHeader(value,maxAge){return `lc_admin=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;}
export function requireAdmin(req,res){if(!isAdmin(req)){send(res,401,{success:false,error:"يجب تسجيل دخول الإدارة أولاً"});return false;}return true;}
export function requirePermission(req,res,permission){if(!requireAdmin(req,res))return false;if(!hasPermission(req,permission)){send(res,403,{success:false,error:"ليست لديك صلاحية تنفيذ هذا الإجراء"});return false;}return true;}
