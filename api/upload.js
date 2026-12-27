"use strict";
const { randomUUID } = require("crypto");

const SUPABASE_URL = (process.env.SUPABASE_URL || "https://hddjyfletidspkehpzfk.supabase.co").replace(/\/$/, "");
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || "sb_publishable_JnTUGKod_QP7KkFJuXEHNA_wMhYVNE8";
const BUCKET = process.env.SUPABASE_UPLOAD_BUCKET || "uploads";

function headers(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Cache-Control", "no-store");
}
function send(res, code, obj) { headers(res); res.statusCode = code; res.setHeader("Content-Type", "application/json; charset=utf-8"); res.end(JSON.stringify(obj)); }

module.exports = async function handler(req, res) {
  headers(res);
  if (req.method === "OPTIONS") { res.statusCode = 204; res.end(); return; }
  if (req.method !== "POST") return send(res, 405, { error: "不支援的請求方式。" });
  try {
    let body = req.body;
    if (!body || typeof body !== "object") {
      const chunks = []; for await (const ch of req) chunks.push(ch);
      try { body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"); } catch { body = {}; }
    }
    const filename = String(body.filename || "upload").slice(0, 120).replace(/[^a-zA-Z0-9._-]/g, "_");
    const contentType = String(body.contentType || "application/octet-stream").slice(0, 100);
    const dataBase64 = String(body.dataBase64 || "");
    if (!dataBase64) return send(res, 400, { error: "沒有檔案內容。" });
    const buf = Buffer.from(dataBase64, "base64");
    const max = 20 * 1024 * 1024;
    if (buf.length > max) return send(res, 400, { error: "檔案超過 20MB 限制。" });
    const key = `${Date.now()}-${randomUUID()}-${filename}`.replace(/^\/+/, "");
    const uploadUrl = `${SUPABASE_URL}/storage/v1/object/${encodeURIComponent(BUCKET)}/${key.split('/').map(encodeURIComponent).join('/')}`;
    const up = await fetch(uploadUrl, {
      method: "POST",
      headers: {
        "apikey": SUPABASE_ANON_KEY,
        "Authorization": "Bearer " + SUPABASE_ANON_KEY,
        "Content-Type": contentType,
        "x-upsert": "true"
      },
      body: buf
    });
    const text = await up.text();
    let json = null; try { json = JSON.parse(text); } catch {}
    if (!up.ok) {
      return send(res, 502, { error: "上傳失敗：" + (json?.message || json?.error || text || up.status), detail: text });
    }
    const publicUrl = `${SUPABASE_URL}/storage/v1/object/public/${encodeURIComponent(BUCKET)}/${key.split('/').map(encodeURIComponent).join('/')}`;
    return send(res, 200, { ok: true, url: publicUrl, contentType, size: buf.length });
  } catch (e) {
    return send(res, 502, { error: "上傳失敗，請稍後再試。", detail: String(e && e.message || e) });
  }
};
