import { put } from "@vercel/blob";
import crypto from "node:crypto";
import { readBody, send } from "../lib/server.js";

const diamonds = new Map([[1000,10],[3000,30],[5000,50],[10000,100],[15000,150],[25000,250]]);
const cash = new Map([[50000,75],[100000,110],[250000,300],[500000,600],[1000000,1500]]);

function priceFor(type, amount, custom) {
  if (type === "diamonds") {
    if (custom === true) {
      const value = Number(amount);
      if (!Number.isFinite(value) || value < 5 || value > 10000) throw new Error("مبلغ الألماس المخصص يجب أن يكون بين 5 و10,000 ريال برازيلي");
      return { amount: Math.floor(value * 100), price: "R$ " + value.toLocaleString("en-US", {minimumFractionDigits:2, maximumFractionDigits:2}), bonus: Math.floor(value * 20) };
    }
    const value = Number(amount);
    if (!diamonds.has(value)) throw new Error("باقة الألماس غير صالحة");
    return { amount: value, price: "R$ " + diamonds.get(value).toLocaleString("en-US") + ",00", bonus: Math.floor(value * 0.2) };
  }
  if (type === "cash") {
    const value = Number(amount);
    if (!cash.has(value)) throw new Error("باقة الفلوس غير صالحة");
    return { amount: value, price: cash.get(value).toLocaleString("en-US") + " ج.م", bonus: 0 };
  }
  throw new Error("نوع الطلب غير متاح حالياً");
}

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, {success:false,error:"Method not allowed"});
  try {
    const body = await readBody(req);
    const playerName = String(body.player_name || "").trim().slice(0,40);
    const serverId = String(body.server_id || "").trim();
    const reference = String(body.reference || "").trim().slice(0,100);
    if (!playerName || !/^[0-9]{1,15}$/.test(serverId)) return send(res,400,{success:false,error:"بيانات اللاعب غير مكتملة"});
    if (reference.length < 3) return send(res,400,{success:false,error:"أدخل الرقم المرجعي للتحويل"});
    const proof = body.proof || {};
    const mime = String(proof.mime || "");
    const base64 = String(proof.data || "");
    if (!["image/jpeg","image/png","image/webp"].includes(mime)) return send(res,400,{success:false,error:"ارفع صورة JPG أو PNG أو WEBP"});
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return send(res,400,{success:false,error:"ملف الإثبات غير صالح"});
    const bytes = Buffer.from(base64,"base64");
    if (!bytes.length || bytes.length > 2 * 1024 * 1024) return send(res,400,{success:false,error:"حجم صورة الإثبات يجب ألا يتجاوز 2 ميجابايت"});
    const expectedExt = mime === "image/jpeg" ? "jpg" : mime === "image/png" ? "png" : "webp";
    const type = String(body.order_type || "");
    const pricing = priceFor(type, body.package_amount, body.custom === true);
    const id = crypto.randomUUID();
    const orderCode = "LC-" + Date.now().toString(36).toUpperCase() + "-" + crypto.randomBytes(2).toString("hex").toUpperCase();
    const proofPath = `proofs/${id}.${expectedExt}`;
    await put(proofPath, bytes, { access:"private", addRandomSuffix:false, contentType:mime });
    const order = {
      id, order_code:orderCode, created_at:new Date().toISOString(),
      player_name:playerName, server_id:serverId, order_type:type,
      package_amount:pricing.amount, price:pricing.price, bonus:pricing.bonus,
      reference, proof_path:proofPath, status:"pending"
    };
    await put(`orders/${id}.json`, JSON.stringify(order), {access:"private",addRandomSuffix:false,contentType:"application/json"});
    return send(res,200,{success:true,order:{order_code:orderCode,price:pricing.price,status:"pending"}});
  } catch (error) {
    console.error("order-create",error);
    return send(res,400,{success:false,error:error.message || "تعذر إنشاء الطلب"});
  }
}
