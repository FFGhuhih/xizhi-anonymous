"use strict";
const { put } = require("@vercel/blob");
const { randomUUID } = require("crypto");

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
    const key = `uploads/${Date.now()}-${randomUUID()}-${filename}`;
    const blob = await put(key, buf, { access: "public", addRandomSuffix: false, contentType });
    return send(res, 200, { ok: true, url: blob.url, contentType, size: buf.length });
  } catch (e) {
    return send(res, 502, { error: "上傳失敗，請稍後再試。", detail: String(e && e.message || e) });
  }
};
