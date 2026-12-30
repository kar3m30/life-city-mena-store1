import { list, del } from "@vercel/blob";
import { readBody, requireAdmin, isOwner, send } from "../../lib/server.js";

async function allPaths(prefix) {
  const paths = [];
  let cursor;
  do {
    const result = await list({ prefix, access: "private", limit: 1000, ...(cursor ? { cursor } : {}) });
    paths.push(...result.blobs.map(blob => blob.pathname));
    cursor = result.hasMore ? result.cursor : undefined;
  } while (cursor);
  return paths;
}

export default async function handler(req, res) {
  if (!requireAdmin(req, res)) return;
  if (!isOwner(req)) return send(res, 403, { success: false, error: "هذه الخاصية متاحة لحساب الإدارة الكاملة فقط" });

  if (req.method === "GET") return send(res, 200, { success: true, owner: true });
  if (req.method !== "POST") return send(res, 405, { success: false, error: "Method not allowed" });

  try {
    const body = await readBody(req);
    if (body.confirm !== "CLEAR_ALL_ORDERS") return send(res, 400, { success: false, error: "تأكيد عملية التصفير غير صالح" });

    const orderPaths = await allPaths("orders/");
    const proofPaths = await allPaths("proofs/");
    const paths = [...orderPaths, ...proofPaths];
    for (let i = 0; i < paths.length; i += 100) {
      await del(paths.slice(i, i + 100), { access: "private" });
    }

    return send(res, 200, {
      success: true,
      deleted_orders: orderPaths.length,
      deleted_proofs: proofPaths.length,
      message: `تم حذف ${orderPaths.length} طلب و${proofPaths.length} صورة إثبات نهائياً.`
    });
  } catch (error) {
    console.error("admin-clear-orders", error);
    return send(res, 500, { success: false, error: "تعذر إكمال تصفير الطلبات. راجع التخزين قبل إعادة المحاولة." });
  }
}
