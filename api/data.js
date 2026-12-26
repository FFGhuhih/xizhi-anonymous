"use strict";
/* 汐止匿名版 資料代理 API（Vercel Serverless Function）
   儲存方式：Vercel Blob 私有儲存（專案連接的 xizhi-board store），
   所有裝置共用同一份 board-data.json，透過本 API 讀寫；未連接儲存時回 503，不使用任何假資料。 */

const { get: blobGet, put: blobPut } = require("@vercel/blob");
const { createHash } = require("crypto");
function authorIdOf(deviceId) {
  return deviceId ? createHash("sha256").update(deviceId).digest("hex").slice(0, 16) : "";
}
const PATH = "board-data.json";
const CATEGORIES = ["生活", "美食", "交通", "租房", "閒聊", "求助"];
const AREAS = ["汐止車站", "五堵", "樟樹灣", "社后", "中興路", "內湖東湖", "其他汐止"];
const ROOMS = ["night", "food", "rent", "commute"];
const EMPTY = () => ({ updatedAt: null, posts: [], chats: { night: [], food: [], rent: [], commute: [] }, reports: [] });

const rate = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const arr = (rate.get(ip) || []).filter((t) => now - t < 60000);
  arr.push(now);
  rate.set(ip, arr);
  return arr.length > 40;
}
function headers(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store");
}
function send(res, code, obj) { headers(res); res.statusCode = code; res.setHeader("Content-Type", "application/json; charset=utf-8"); res.end(JSON.stringify(obj)); }
function str(v, max) { return typeof v === "string" ? v.trim().slice(0, max) : ""; }
function validDevice(v) { return typeof v === "string" && /^[A-Za-z0-9-]{8,64}$/.test(v); }
function validColor(v) { return typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v); }
function storageConfigured() {
  return !!(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN || process.env.VERCEL_OIDC_TOKEN);
}
function normalize(data) {
  if (!data || typeof data !== "object") return EMPTY();
  if (!Array.isArray(data.posts)) data.posts = [];
  if (!data.chats || typeof data.chats !== "object") data.chats = { night: [], food: [], rent: [], commute: [] };
  for (const id of ROOMS) if (!Array.isArray(data.chats[id])) data.chats[id] = [];
  if (!Array.isArray(data.reports)) data.reports = [];
  return data;
}
async function readStore() {
  const result = await blobGet(PATH, { access: "private", useCache: false });
  if (!result || !result.stream) return EMPTY();
  const text = await new Response(result.stream).text();
  try { return normalize(JSON.parse(text)); } catch { return EMPTY(); }
}
async function writeStore(data) {
  await blobPut(PATH, JSON.stringify(data, null, 2), {
    access: "private",
    allowOverwrite: true,
    addRandomSuffix: false,
    contentType: "application/json",
  });
}
function sanitize(data, deviceId) {
  return {
    updatedAt: data.updatedAt || null,
    posts: [...data.posts].sort((a, b) => b.ts - a.ts).map((p) => ({
      id: p.id, nickname: p.nickname, color: p.color, category: p.category, area: p.area,
      title: p.title, body: p.body, ts: p.ts, authorId: authorIdOf(p.deviceId),
      mine: p.deviceId === deviceId,
      likes: Array.isArray(p.likedBy) ? p.likedBy.length : 0,
      liked: Array.isArray(p.likedBy) && p.likedBy.includes(deviceId),
      comments: (p.comments || []).map((c) => ({
        id: c.id, nickname: c.nickname, color: c.color, text: c.text, ts: c.ts, authorId: authorIdOf(c.deviceId), mine: c.deviceId === deviceId,
      })),
    })),
    chats: Object.fromEntries(ROOMS.map((id) => [id, (data.chats[id] || []).map((m) => ({
      id: m.id, nickname: m.nickname, color: m.color, text: m.text, ts: m.ts, authorId: authorIdOf(m.deviceId), mine: m.deviceId === deviceId,
    }))])),
  };
}
async function mutate(mutator) {
  const data = await readStore();
  const result = mutator(data);
  if (result === false) return null;
  data.updatedAt = new Date().toISOString();
  await writeStore(data);
  return data;
}

module.exports = async function handler(req, res) {
  headers(res);
  if (req.method === "OPTIONS") { res.statusCode = 204; res.end(); return; }
  try {
    if (!storageConfigured()) {
      return send(res, 503, { error: "資料儲存尚未設定，請稍後再試。" });
    }
    const url = new URL(req.url, "http://localhost");
    if (req.method === "GET") {
      const deviceId = url.searchParams.get("device") || "";
      const data = await readStore();
      return send(res, 200, sanitize(data, deviceId));
    }
    if (req.method !== "POST") return send(res, 405, { error: "不支援的請求方式。" });

    const ip = (req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown").toString().split(",")[0];
    if (rateLimited(ip)) return send(res, 429, { error: "操作太頻繁，請稍等一下再試。" });

    let body = req.body;
    if (!body || typeof body !== "object") {
      const chunks = [];
      for await (const ch of req) chunks.push(ch);
      try { body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"); } catch { body = {}; }
    }
    const deviceId = validDevice(body.deviceId) ? body.deviceId : "";
    if (!deviceId) return send(res, 400, { error: "裝置識別無效，請重新整理後再試。" });
    const nickname = str(body.nickname, 20) || "匿名";
    const color = validColor(body.color) ? body.color : "#0f766e";
    const now = Date.now();
    let data = null;

    if (body.action === "createPost") {
      const title = str(body.title, 60), text = str(body.body, 600);
      if (!title || !text || !CATEGORIES.includes(body.category) || !AREAS.includes(body.area)) {
        return send(res, 400, { error: "貼文內容不完整或分類錯誤。" });
      }
      data = await mutate((d) => {
        d.posts.unshift({ id: crypto.randomUUID(), deviceId, nickname, color, category: body.category, area: body.area, title, body: text, ts: now, likedBy: [], comments: [] });
      });
    } else if (body.action === "toggleLike") {
      const postId = str(body.postId, 64);
      data = await mutate((d) => {
        const p = d.posts.find((x) => x.id === postId);
        if (!p) return false;
        p.likedBy = Array.isArray(p.likedBy) ? p.likedBy : [];
        if (body.liked) { if (!p.likedBy.includes(deviceId)) p.likedBy.push(deviceId); }
        else p.likedBy = p.likedBy.filter((x) => x !== deviceId);
      });
    } else if (body.action === "addComment") {
      const postId = str(body.postId, 64), text = str(body.text, 300);
      if (!text) return send(res, 400, { error: "留言內容不能空白。" });
      data = await mutate((d) => {
        const p = d.posts.find((x) => x.id === postId);
        if (!p) return false;
        p.comments = p.comments || [];
        p.comments.push({ id: crypto.randomUUID(), deviceId, nickname, color, text, ts: now });
      });
    } else if (body.action === "deletePost") {
      const postId = str(body.postId, 64);
      data = await mutate((d) => {
        const i = d.posts.findIndex((x) => x.id === postId && x.deviceId === deviceId);
        if (i < 0) return false;
        d.posts.splice(i, 1);
      });
    } else if (body.action === "deleteComment") {
      const postId = str(body.postId, 64), commentId = str(body.commentId, 64);
      data = await mutate((d) => {
        const p = d.posts.find((x) => x.id === postId);
        if (!p || !Array.isArray(p.comments)) return false;
        const i = p.comments.findIndex((c) => c.id === commentId && c.deviceId === deviceId);
        if (i < 0) return false;
        p.comments.splice(i, 1);
      });
    } else if (body.action === "report") {
      const targetType = str(body.targetType, 16), targetId = str(body.targetId, 64), postId = str(body.postId, 64);
      const reason = str(body.reason, 20) || "其他";
      if (!["post", "comment", "chat"].includes(targetType) || !targetId) {
        return send(res, 400, { error: "檢舉內容無效。" });
      }
      data = await mutate((d) => {
        let target = null, roomId = null;
        if (targetType === "post") {
          target = d.posts.find((x) => x.id === targetId) || null;
        } else if (targetType === "comment") {
          for (const p of d.posts) {
            const c = (p.comments || []).find((x) => x.id === targetId && (!postId || p.id === postId));
            if (c) { target = c; break; }
          }
        } else {
          for (const id of ROOMS) {
            const m = (d.chats[id] || []).find((x) => x.id === targetId);
            if (m) { target = m; roomId = id; break; }
          }
        }
        if (!target || target.deviceId === deviceId) return false;
        if (d.reports.some((r) => r.reporterDeviceId === deviceId && r.targetType === targetType && r.targetId === targetId)) return false;
        d.reports.push({
          id: crypto.randomUUID(), reporterDeviceId: deviceId, targetType, targetId,
          postId: targetType === "post" ? targetId : (postId || null), roomId,
          authorDeviceId: target.deviceId,
          excerpt: String(target.title || target.text || "").slice(0, 100),
          reason, ts: now, status: "open",
        });
      });
    } else if (body.action === "deleteChat") {
      const roomId = str(body.roomId, 32), messageId = str(body.messageId, 64);
      if (!ROOMS.includes(roomId) || !messageId) return send(res, 400, { error: "聊天室或訊息無效。" });
      data = await mutate((d) => {
        const i = (d.chats[roomId] || []).findIndex((m) => m.id === messageId && m.deviceId === deviceId);
        if (i < 0) return false;
        d.chats[roomId].splice(i, 1);
      });
    } else if (body.action === "addChat") {
      const roomId = str(body.roomId, 32), text = str(body.text, 300);
      if (!ROOMS.includes(roomId) || !text) return send(res, 400, { error: "聊天室或內容無效。" });
      data = await mutate((d) => {
        d.chats[roomId].push({ id: crypto.randomUUID(), deviceId, nickname, color, text, ts: now });
        if (d.chats[roomId].length > 300) d.chats[roomId] = d.chats[roomId].slice(-300);
      });
    } else {
      return send(res, 400, { error: "不支援的操作。" });
    }
    if (!data) {
      const cur = await readStore();
      return send(res, 200, sanitize(cur, deviceId));
    }
    return send(res, 200, sanitize(data, deviceId));
  } catch (e) {
    return send(res, 502, { error: "伺服器忙碌中，請稍後再試。" });
  }
};
