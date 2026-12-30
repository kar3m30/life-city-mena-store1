import crypto from "node:crypto";

export function send(res, status, data, headers = {}) {
  res.statusCode = status;
  for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(data));
}

export function readBody(req) {
  if (req.body && typeof req.body === "object") return Promise.resolve(req.body);
  if (typeof req.body === "string" && req.body) {
    try { return Promise.resolve(JSON.parse(req.body)); }
    catch { return Promise.reject(new Error("بيانات الطلب غير صالحة")); }
  }
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", chunk => {
      data += chunk;
      if (data.length > 5_500_000) {
        reject(new Error("حجم الطلب كبير جداً"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try { resolve(JSON.parse(data || "{}")); }
      catch { reject(new Error("بيانات الطلب غير صالحة")); }
    });
    req.on("error", reject);
  });
}

function safeEqual(a, b) {
  const aa = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}

export function makeSession(username) {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("ADMIN_SESSION_SECRET غير مضبوط");
  const payload = Buffer.from(JSON.stringify({ username, exp: Date.now() + 8 * 60 * 60 * 1000 })).toString("base64url");
  const signature = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  return payload + "." + signature;
}

export function isAdmin(req) {
  try {
    const secret = process.env.ADMIN_SESSION_SECRET;
    if (!secret || secret.length < 32) return false;
    const raw = req.headers.cookie || "";
    const token = raw.split(";").map(x => x.trim()).find(x => x.startsWith("lc_admin="))?.slice(9);
    if (!token) return false;
    const [payload, signature] = token.split(".");
    if (!payload || !signature) return false;
    const expected = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
    if (!safeEqual(signature, expected)) return false;
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return data.username === process.env.ADMIN_USERNAME && Number(data.exp) > Date.now();
  } catch { return false; }
}

export function cookieHeader(value, maxAge) {
  return `lc_admin=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

export function requireAdmin(req, res) {
  if (!isAdmin(req)) {
    send(res, 401, { success: false, error: "يجب تسجيل دخول الإدارة أولاً" });
    return false;
  }
  return true;
}
