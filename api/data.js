"use strict";
/* 汐止匿名版 資料代理 API（Vercel Serverless Function）
   儲存方式：透過 GitHub Contents API 讀寫 repo 內的 board-data.json（所有裝置共用同一份真實資料）。
   需要環境變數 GH_TOKEN（GitHub 存取權杖，僅伺服器端使用，不會出現在前端）。
   未設定時回 503，不使用任何假資料。 */

const OWNER = process.env.GH_OWNER || "FFGhuhih";
const REPO = process.env.GH_REPO || "xizhi-anonymous";
const BRANCH = process.env.GH_BRANCH || "main";
const PATH = "board-data.json";
const CATEGORIES = ["生活", "美食", "交通", "租房", "閒聊", "求助"];
const AREAS = ["汐止車站", "五堵", "樟樹灣", "社后", "中興路", "內湖東湖", "其他汐止"];
const ROOMS = ["night", "food", "rent", "commute"];
const EMPTY = () => ({ updatedAt: null, posts: [], chats: { night: [], food: [], rent: [], commute: [] } });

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

async function ghRequest(method, body) {
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  if (!token) { const e = new Error("storage not configured"); e.code = 503; throw e; }
  const r = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/${PATH}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "User-Agent": "xizhi-anonymous-api",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return r;
}
async function readStore() {
  const r = await ghRequest("GET");
  if (r.status === 404) return { data: EMPTY(), sha: null };
  if (!r.ok) { const e = new Error("github read failed " + r.status); e.code = 502; throw e; }
  const j = await r.json();
  const json = Buffer.from(j.content || "", "base64").toString("utf8");
  let data;
  try { data = JSON.parse(json); } catch { data = EMPTY(); }
  if (!Array.isArray(data.posts)) data.posts = [];
  if (!data.chats || typeof data.chats !== "object") data.chats = { night: [], food: [], rent: [], commute: [] };
  for (const id of ROOMS) if (!Array.isArray(data.chats[id])) data.chats[id] = [];
  return { data, sha: j.sha };
}
async function writeStore(data, sha, message) {
  const content = Buffer.from(JSON.stringify(data, null, 2), "utf8").toString("base64");
  const body = { message, content, branch: BRANCH };
  if (sha) body.sha = sha;
  const r = await ghRequest("PUT", body);
  if (!r.ok) { const e = new Error("github write failed " + r.status); e.code = r.status === 409 || r.status === 422 ? 409 : 502; throw e; }
}
function sanitize(data, deviceId) {
  return {
    updatedAt: data.updatedAt || null,
    posts: [...data.posts].sort((a, b) => b.ts - a.ts).map((p) => ({
      id: p.id, nickname: p.nickname, color: p.color, category: p.category, area: p.area,
      title: p.title, body: p.body, ts: p.ts,
      mine: p.deviceId === deviceId,
      likes: Array.isArray(p.likedBy) ? p.likedBy.length : 0,
      liked: Array.isArray(p.likedBy) && p.likedBy.includes(deviceId),
      comments: (p.comments || []).map((c) => ({
        id: c.id, nickname: c.nickname, color: c.color, text: c.text, ts: c.ts, mine: c.deviceId === deviceId,
      })),
    })),
    chats: Object.fromEntries(ROOMS.map((id) => [id, (data.chats[id] || []).map((m) => ({
      id: m.id, nickname: m.nickname, color: m.color, text: m.text, ts: m.ts, mine: m.deviceId === deviceId,
    }))])),
  };
}
function cleanData(data) { return data; }

async function mutate(mutator, message) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, sha } = await readStore();
    const result = mutator(data);
    if (result === false) return null; // 不需寫入
    data.updatedAt = new Date().toISOString();
    try {
      await writeStore(data, sha, message);
      return data;
    } catch (e) {
      if (e.code !== 409 || attempt === 2) throw e;
    }
  }
}

module.exports = async function handler(req, res) {
  headers(res);
  if (req.method === "OPTIONS") { res.statusCode = 204; res.end(); return; }
  try {
    if (!process.env.GH_TOKEN && !process.env.GITHUB_TOKEN) {
      return send(res, 503, { error: "資料儲存尚未設定，請稍後再試。" });
    }
    const url = new URL(req.url, "http://localhost");
    if (req.method === "GET") {
      const deviceId = url.searchParams.get("device") || "";
      const { data } = await readStore();
      return send(res, 200, sanitize(cleanData(data), deviceId));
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
      }, "新增匿名貼文");
    } else if (body.action === "toggleLike") {
      const postId = str(body.postId, 64);
      data = await mutate((d) => {
        const p = d.posts.find((x) => x.id === postId);
        if (!p) return false;
        p.likedBy = Array.isArray(p.likedBy) ? p.likedBy : [];
        if (body.liked) { if (!p.likedBy.includes(deviceId)) p.likedBy.push(deviceId); }
        else p.likedBy = p.likedBy.filter((x) => x !== deviceId);
      }, "更新按讚");
    } else if (body.action === "addComment") {
      const postId = str(body.postId, 64), text = str(body.text, 300);
      if (!text) return send(res, 400, { error: "留言內容不能空白。" });
      data = await mutate((d) => {
        const p = d.posts.find((x) => x.id === postId);
        if (!p) return false;
        p.comments = p.comments || [];
        p.comments.push({ id: crypto.randomUUID(), deviceId, nickname, color, text, ts: now });
      }, "新增匿名留言");
    } else if (body.action === "deletePost") {
      const postId = str(body.postId, 64);
      data = await mutate((d) => {
        const i = d.posts.findIndex((x) => x.id === postId && x.deviceId === deviceId);
        if (i < 0) return false;
        d.posts.splice(i, 1);
      }, "刪除自己的貼文");
    } else if (body.action === "deleteComment") {
      const postId = str(body.postId, 64), commentId = str(body.commentId, 64);
      data = await mutate((d) => {
        const p = d.posts.find((x) => x.id === postId);
        if (!p || !Array.isArray(p.comments)) return false;
        const i = p.comments.findIndex((c) => c.id === commentId && c.deviceId === deviceId);
        if (i < 0) return false;
        p.comments.splice(i, 1);
      }, "刪除自己的留言");
    } else if (body.action === "addChat") {
      const roomId = str(body.roomId, 32), text = str(body.text, 300);
      if (!ROOMS.includes(roomId) || !text) return send(res, 400, { error: "聊天室或內容無效。" });
      data = await mutate((d) => {
        d.chats[roomId].push({ id: crypto.randomUUID(), deviceId, nickname, color, text, ts: now });
        if (d.chats[roomId].length > 300) d.chats[roomId] = d.chats[roomId].slice(-300);
      }, "新增聊天訊息");
    } else {
      return send(res, 400, { error: "不支援的操作。" });
    }
    if (!data) { // mutation target not found: return current state
      const cur = await readStore();
      return send(res, 200, sanitize(cur.data, deviceId));
    }
    return send(res, 200, sanitize(data, deviceId));
  } catch (e) {
    const code = e.code && Number.isInteger(e.code) ? e.code : 500;
    return send(res, code, { error: code === 503 ? "資料儲存尚未設定，請稍後再試。" : "伺服器忙碌中，請稍後再試。" });
  }
};
