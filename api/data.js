"use strict";
/* 汐止匿名版 API v2（Supabase JSON 儲存） */
const { createHash, randomUUID } = require("crypto");

const STORE_KEY = "board-data";
const ROLES = ["owner", "developer", "chief_admin", "admin", "tester", "visitor"];
const ROLE_RANK = { owner: 6, developer: 5, chief_admin: 4, admin: 3, tester: 2, visitor: 1 };
const OWNER_EMAIL = "xizhong.1968@gmail.com";
const SUPABASE_URL = (process.env.SUPABASE_URL || "https://hddjyfletidspkehpzfk.supabase.co").replace(/\/$/, "");
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || "sb_publishable_JnTUGKod_QP7KkFJuXEHNA_wMhYVNE8";

function nowIso() { return new Date().toISOString(); }
function uid() { return "U" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase(); }
function hashPass(pass, salt) { return createHash("sha256").update(String(salt) + ":" + String(pass)).digest("hex"); }
function makeToken() { return randomUUID() + randomUUID().replace(/-/g, ""); }
function clean(v, max) { return typeof v === "string" ? v.trim().slice(0, max) : ""; }
function okEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }
function roleRank(role) { return ROLE_RANK[role] || 0; }
function isAdmin(role) { return roleRank(role) >= 3; }

function empty() {
  return {
    updatedAt: null,
    users: [],
    sessions: [],
    posts: [],
    chats: {
      official: {
        xiyu: { id: "xiyu", name: "汐雨閒聊室", desc: "汐止日常閒聊", messages: [] },
        foodie: { id: "foodie", name: "吃貨交換所", desc: "汐止美食分享", messages: [] },
      },
      groups: [],
      direct: []
    },
    places: [],
    announcements: [],
    reports: [],
    settings: {
      siteOpen: true,
      siteClosedReason: "",
      countdown: { enabled: false, target: "", label: "" }
    },
    games: { leaderboard: { chess: {}, go: {}, draw: {}, connect6: {} }, matches: [] }
  };
}

function normalize(data) {
  const d = Object.assign(empty(), data && typeof data === "object" ? data : {});
  d.users = Array.isArray(d.users) ? d.users : [];
  d.sessions = Array.isArray(d.sessions) ? d.sessions : [];
  d.posts = Array.isArray(d.posts) ? d.posts : [];
  d.chats = d.chats && typeof d.chats === "object" ? d.chats : empty().chats;
  if (!d.chats.official) d.chats.official = empty().chats.official;
  if (!d.chats.official.xiyu) d.chats.official.xiyu = { id: "xiyu", name: "汐雨閒聊室", desc: "汐止日常閒聊", messages: [] };
  if (!d.chats.official.foodie) d.chats.official.foodie = { id: "foodie", name: "吃貨交換所", desc: "汐止美食分享", messages: [] };
  d.chats.groups = Array.isArray(d.chats.groups) ? d.chats.groups : [];
  d.chats.direct = Array.isArray(d.chats.direct) ? d.chats.direct : [];
  d.places = Array.isArray(d.places) ? d.places : [];
  d.announcements = Array.isArray(d.announcements) ? d.announcements : [];
  d.reports = Array.isArray(d.reports) ? d.reports : [];
  d.testerApplications = Array.isArray(d.testerApplications) ? d.testerApplications : [];
  d.support = Array.isArray(d.support) ? d.support : [];
  d.settings = d.settings && typeof d.settings === "object" ? d.settings : empty().settings;
  if (!d.settings.countdown) d.settings.countdown = { enabled: false, target: "", label: "" };
  d.games = d.games && typeof d.games === "object" ? d.games : empty().games;
  if (!d.games.leaderboard) d.games.leaderboard = { chess: {}, go: {}, draw: {}, connect6: {} };
  for (const g of ["chess", "go", "draw", "connect6"]) if (!d.games.leaderboard[g]) d.games.leaderboard[g] = {};
  d.games.matches = Array.isArray(d.games.matches) ? d.games.matches : [];
  return d;
}

function storageConfigured() {
  return !!(SUPABASE_URL && SUPABASE_ANON_KEY);
}
function headers(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Cache-Control", "no-store");
}
function send(res, code, obj) { headers(res); res.statusCode = code; res.setHeader("Content-Type", "application/json; charset=utf-8"); res.end(JSON.stringify(obj)); }

async function sbFetch(path, init={}) {
  const res = await fetch(SUPABASE_URL + path, {
    ...init,
    headers: {
      "apikey": SUPABASE_ANON_KEY,
      "Authorization": "Bearer " + SUPABASE_ANON_KEY,
      "Content-Type": "application/json",
      ...(init.headers || {})
    }
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { ok: res.ok, status: res.status, json, text };
}

async function readStore() {
  const r = await sbFetch(`/rest/v1/app_store?select=value&key=eq.${encodeURIComponent(STORE_KEY)}&limit=1`, { method: "GET" });
  if (!r.ok) throw new Error("Supabase 讀取失敗: " + r.status + " " + (r.text || "").slice(0, 200));
  const row = Array.isArray(r.json) ? r.json[0] : null;
  if (!row || !row.value) return empty();
  return normalize(row.value);
}
async function writeStore(data) {
  const payload = { key: STORE_KEY, value: data, updated_at: new Date().toISOString() };
  const r = await sbFetch(`/rest/v1/app_store?on_conflict=key`, {
    method: "POST",
    headers: { "Prefer": "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(payload)
  });
  if (!r.ok) throw new Error("Supabase 寫入失敗: " + r.status + " " + (r.text || "").slice(0, 200));
}

function getGeo(req) {
  const country = clean(req.headers["x-vercel-ip-country"] || "", 40);
  const city = clean(req.headers["x-vercel-ip-city"] || "", 60);
  const region = clean(req.headers["x-vercel-ip-country-region"] || "", 40);
  // 簡單映射
  const countryMap = { TW: "台灣", US: "美國", JP: "日本", HK: "香港", CN: "中國", KR: "韓國", SG: "新加坡" };
  const twCityMap = { Taipei: "台北市", "New Taipei": "新北市", Taoyuan: "桃園市", Taichung: "台中市", Tainan: "台南市", Kaohsiung: "高雄市", Keelung: "基隆市", Hsinchu: "新竹市", Miaoli: "苗栗縣", Changhua: "彰化縣", Nantou: "南投縣", Yunlin: "雲林縣", Chiayi: "嘉義市", Pingtung: "屏東縣", Yilan: "宜蘭縣", Hualien: "花蓮縣", Taitung: "台東縣" };
  const cName = countryMap[country] || country || "未知";
  let cityName = "";
  try { cityName = decodeURIComponent(city); } catch { cityName = city; }
  if (country === "TW") {
    const mapped = twCityMap[cityName] || twCityMap[region] || cityName || "台灣";
    return mapped;
  }
  return cName;
}

function publicUser(u) {
  return {
    id: u.id, uid: u.uid, name: u.name, bio: u.bio || "", avatar: u.avatar || "", banner: u.banner || "",
    role: u.role || "visitor", location: (u.privacy && u.privacy.showLocation === false) ? "不公開" : (u.location || "未知"),
    badges: Array.isArray(u.badges) ? u.badges : [],
    createdAt: u.createdAt || null,
  };
}
function selfUser(u) {
  return {
    ...publicUser(u),
    email: u.email,
    privacy: u.privacy || { showLocation: true, showBio: true },
    settings: u.settings || {},
    likedPosts: Array.isArray(u.likedPosts) ? u.likedPosts : [],
    favPosts: Array.isArray(u.favPosts) ? u.favPosts : [],
    history: Array.isArray(u.history) ? u.history : [],
  };
}

function getSessionUser(data, req, body) {
  const token = clean((req.headers.authorization || "").replace(/^Bearer\s+/i, ""), 200) || clean(body && body.token, 200);
  if (!token) return null;
  const s = data.sessions.find(x => x.token === token);
  if (!s) return null;
  const u = data.users.find(x => x.id === s.userId);
  return u || null;
}

function sanitizeForUser(data, user) {
  const uid = user ? user.id : null;
  const isAdm = user && isAdmin(user.role);
  const visiblePosts = data.posts
    .filter(p => p.status === "approved" || (uid && p.authorUserId === uid) || isAdm)
    .sort((a,b)=> (b.ts||0)-(a.ts||0))
    .map(p => ({
      id: p.id,
      nickname: "匿名用戶",
      title: p.title, body: p.body, tags: p.tags || [], media: p.media || [],
      ts: p.ts, status: p.status, reason: p.reason || "",
      likes: Array.isArray(p.likes) ? p.likes.length : 0,
      liked: uid ? (Array.isArray(p.likes) && p.likes.includes(uid)) : false,
      fav: uid ? !!(user.favPosts || []).includes(p.id) : false,
      mine: uid ? p.authorUserId === uid : false,
      canDelete: uid ? (p.authorUserId === uid || isAdm) : false,
      comments: (p.comments || []).map(c => ({
        id: c.id, nickname: "匿名用戶", text: c.text, ts: c.ts,
        mine: uid ? c.userId === uid : false,
        canDelete: uid ? (c.userId === uid || isAdm) : false
      }))
    }));

  const announcements = [...data.announcements].sort((a,b)=> (b.ts||0)-(a.ts||0)).slice(0, 100).map(a => ({
    id: a.id, title: a.title, body: a.body, ts: a.ts, authorName: a.authorName || "管理員"
  }));

  const places = [...data.places].sort((a,b)=> (b.ts||0)-(a.ts||0)).map(p => ({
    id: p.id, name: p.name, desc: p.desc, mapUrl: p.mapUrl, cover: p.cover || "",
    status: p.status || "approved", reason: p.reason || "",
    ts: p.ts, rating: p.rating || 0, ratingCount: p.ratingCount || 0,
    comments: (p.comments || []).map(c => ({ id:c.id, name:c.name, text:c.text, ts:c.ts, rating:c.rating||0 })),
    mine: uid ? p.authorUserId === uid : false
  })).filter(p => p.status === "approved" || p.mine || isAdm);

  const members = data.users.map(publicUser);

  // chats visible
  const official = {};
  for (const k of Object.keys(data.chats.official || {})) {
    const r = data.chats.official[k];
    official[k] = {
      id: r.id, name: r.name, desc: r.desc, official: true,
      muted: uid ? (r.mutedBy || []).includes(uid) : false,
      hidden: false,
      messages: (r.messages || []).slice(-200).map(m => ({
        id: m.id, userId: m.userId, name: m.name, text: m.text, ts: m.ts, mine: uid ? m.userId === uid : false,
        media: m.media || null, replyTo: m.replyTo || null, unsent: !!m.unsent
      }))
    };
  }
  const groups = (data.chats.groups || []).filter(g => !uid || (g.memberIds || []).includes(uid) || isAdm).map(g => ({
    id: g.id, name: g.name, desc: g.desc || "群組", official: false, ownerId: g.ownerId,
    memberIds: g.memberIds || [],
    muted: uid ? (g.mutedBy || []).includes(uid) : false,
    hidden: uid ? (g.hiddenBy || []).includes(uid) : false,
    messages: (g.messages || []).slice(-200).map(m => ({
      id: m.id, userId: m.userId, name: m.name, text: m.text, ts: m.ts, mine: uid ? m.userId === uid : false,
      media: m.media || null, replyTo: m.replyTo || null, unsent: !!m.unsent
    }))
  }));

  // direct chats for user
  const directs = (data.chats.direct || []).filter(d => uid && (d.a === uid || d.b === uid)).map(d => {
    const otherId = d.a === uid ? d.b : d.a;
    const other = data.users.find(u => u.id === otherId);
    return {
      id: d.id, otherId, name: other ? other.name : "成員", avatar: other ? other.avatar : "",
      messages: (d.messages || []).slice(-200).map(m => ({ id:m.id, userId:m.userId, name:m.name, text:m.text, ts:m.ts, mine: uid ? m.userId === uid : false, media:m.media||null, replyTo:m.replyTo||null, unsent:!!m.unsent }))
    };
  });

  const leaderboard = {};
  for (const g of ["chess","go","draw","connect6"]) {
    const scores = data.games.leaderboard[g] || {};
    leaderboard[g] = Object.entries(scores).map(([userId, score]) => {
      const u = data.users.find(x=>x.id===userId);
      return { userId, name: u ? u.name : "成員", score: Number(score)||0 };
    }).sort((a,b)=>b.score-a.score).slice(0,10);
  }

  return {
    updatedAt: data.updatedAt,
    me: user ? selfUser(user) : null,
    site: data.settings,
    posts: visiblePosts,
    announcements,
    places,
    members,
    chats: { official, groups, directs },
    leaderboard,
    mySupport: user ? ((data.support||[]).find(t=>t.userId===user.id) || null) : null,
    admin: isAdm ? {
      users: data.users.map(u => ({ ...publicUser(u), email: u.email, status: u.status || "active", lastSeen: u.lastSeen || null })),
      reports: [...data.reports].sort((a,b)=>b.ts-a.ts).slice(0,200),
      testerApplications: [...data.testerApplications].sort((a,b)=>b.ts-a.ts).slice(0,200),
      support: [...(data.support||[])].sort((a,b)=>(b.updatedAt||b.ts||0)-(a.updatedAt||a.ts||0)).slice(0,200),
      pendingPosts: data.posts.filter(p=>p.status==="pending").sort((a,b)=>b.ts-a.ts),
      pendingPlaces: data.places.filter(p=>p.status==="pending").sort((a,b)=>b.ts-a.ts),
      analytics: {
        totalUsers: data.users.length,
        totalPosts: data.posts.length,
        approvedPosts: data.posts.filter(p=>p.status==="approved").length,
        pendingPosts: data.posts.filter(p=>p.status==="pending").length,
        totalMessages: Object.values(data.chats.official||{}).reduce((n,r)=>n+(r.messages||[]).length,0) + (data.chats.groups||[]).reduce((n,g)=>n+(g.messages||[]).length,0),
        totalPlaces: data.places.length,
        totalAnnouncements: data.announcements.length,
      }
    } : null
  };
}

async function mutate(mutator) {
  const data = await readStore();
  const result = await mutator(data);
  if (result && result.error) return { data, error: result.error, status: result.status || 400 };
  data.updatedAt = nowIso();
  await writeStore(data);
  return { data };
}

module.exports = async function handler(req, res) {
  headers(res);
  if (req.method === "OPTIONS") { res.statusCode = 204; res.end(); return; }
  try {
    if (!storageConfigured()) return send(res, 503, { error: "資料儲存尚未設定。" });

    let body = {};
    if (req.method === "POST") {
      if (req.body && typeof req.body === "object") body = req.body;
      else {
        const chunks = []; for await (const ch of req) chunks.push(ch);
        try { body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"); } catch { body = {}; }
      }
    }
    const url = new URL(req.url, "http://localhost");
    const action = clean(body.action || url.searchParams.get("action") || "sync", 40);

    // read-only sync
    if (req.method === "GET" || action === "sync") {
      const data = await readStore();
      const user = getSessionUser(data, req, body);
      return send(res, 200, sanitizeForUser(data, user));
    }

    if (req.method !== "POST") return send(res, 405, { error: "不支援的請求方式。" });

    const result = await mutate(async (data) => {
      const geo = getGeo(req);
      const user = getSessionUser(data, req, body);
      if (user) { user.lastSeen = nowIso(); if (!user.location || user.location === "未知") user.location = geo; }

      // Auth
      if (action === "register") {
        const name = clean(body.name, 20);
        const email = clean(body.email, 100).toLowerCase();
        const pass = String(body.password || "");
        const agree = !!body.agree;
        if (!name) return { error: "請輸入暱稱。" };
        if (!okEmail(email)) return { error: "請輸入有效的 Email。" };
        if (pass.length < 8) return { error: "密碼至少 8 碼。" };
        if (!agree) return { error: "請先同意隱私政策與免責條款。" };
        if (data.users.some(u => u.email.toLowerCase() === email)) return { error: "這個 Email 已註冊。" };
        const salt = randomUUID();
        const role = email === OWNER_EMAIL ? "owner" : "visitor";
        const u = {
          id: randomUUID(), uid: uid(), email, salt, passHash: hashPass(pass, salt),
          name, bio: "", avatar: "", banner: "", role,
          createdAt: nowIso(), lastSeen: nowIso(), location: geo,
          privacy: { showLocation: true, showBio: true },
          settings: {}, likedPosts: [], favPosts: [], history: [], blockedUsers: [], status: "active"
        };
        data.users.push(u);
        const token = makeToken();
        data.sessions.push({ token, userId: u.id, createdAt: nowIso() });
        return { token, userId: u.id };
      }

      if (action === "login") {
        const email = clean(body.email, 100).toLowerCase();
        const pass = String(body.password || "");
        const u = data.users.find(x => x.email.toLowerCase() === email);
        if (!u || u.passHash !== hashPass(pass, u.salt)) return { error: "Email 或密碼錯誤。" };
        if (u.status === "banned") return { error: "此帳號目前無法使用。" };
        if (email === OWNER_EMAIL && u.role !== "owner") u.role = "owner";
        u.lastSeen = nowIso(); u.location = geo || u.location;
        const token = makeToken();
        data.sessions.push({ token, userId: u.id, createdAt: nowIso() });
        // cleanup old sessions
        data.sessions = data.sessions.filter(s => s.userId !== u.id || s.token === token || (Date.now() - new Date(s.createdAt||0).getTime() < 1000*60*60*24*30)).slice(-500);
        return { token, userId: u.id };
      }

      if (action === "supabaseAuth") {
        const accessToken = clean(body.accessToken, 4000);
        if (!accessToken) return { error: "缺少 Supabase 登入資訊。" };
        let su = null;
        try {
          const resp = await fetch(SUPABASE_URL.replace(/\/$/, "") + "/auth/v1/user", {
            headers: { "apikey": SUPABASE_ANON_KEY, "Authorization": "Bearer " + accessToken }
          });
          su = await resp.json().catch(() => null);
          if (!resp.ok || !su || !su.id) return { error: "Supabase 登入驗證失敗，請重新登入。" };
        } catch (e) {
          return { error: "無法連線 Supabase 驗證服務，請稍後再試。" };
        }
        const email = clean(su.email || "", 100).toLowerCase();
        if (!email) return { error: "Supabase 帳號缺少 Email。" };
        const meta = (su.user_metadata && typeof su.user_metadata === "object") ? su.user_metadata : {};
        const name = clean(meta.name || meta.full_name || meta.user_name || email.split("@")[0], 20) || "使用者";
        let u = data.users.find(x => x.supabaseId === su.id || (email && x.email.toLowerCase() === email));
        if (!u) {
          u = {
            id: randomUUID(), uid: uid(), supabaseId: su.id, email, salt: randomUUID(), passHash: "",
            name, bio: "", avatar: "", banner: "", role: email === OWNER_EMAIL ? "owner" : "visitor",
            createdAt: nowIso(), lastSeen: nowIso(), location: geo,
            privacy: { showLocation: true, showBio: true },
            settings: {}, likedPosts: [], favPosts: [], history: [], blockedUsers: [], status: "active"
          };
          data.users.push(u);
        } else {
          u.supabaseId = su.id;
          u.email = email || u.email;
          u.name = u.name || name;
          if (email === OWNER_EMAIL && u.role !== "owner") u.role = "owner";
          u.lastSeen = nowIso();
          u.location = geo || u.location;
        }
        const token = makeToken();
        data.sessions.push({ token, userId: u.id, createdAt: nowIso() });
        data.sessions = data.sessions.filter(s => s.userId !== u.id || s.token === token || (Date.now() - new Date(s.createdAt||0).getTime() < 1000*60*60*24*30)).slice(-500);
        return { token, userId: u.id };
      }

      if (action === "logout") {
        const token = clean((req.headers.authorization || "").replace(/^Bearer\s+/i, ""), 200) || clean(body.token, 200);
        data.sessions = data.sessions.filter(s => s.token !== token);
        return { ok: true };
      }

      // All actions below require login
      if (!user) return { error: "請先登入。", status: 401 };

      if (action === "updateProfile") {
        user.name = clean(body.name, 20) || user.name;
        user.bio = clean(body.bio, 160);
        if (typeof body.avatar === "string") user.avatar = clean(body.avatar, 500000);
        if (typeof body.banner === "string") user.banner = clean(body.banner, 500000);
        if (body.privacy && typeof body.privacy === "object") {
          user.privacy = { ...user.privacy, showLocation: !!body.privacy.showLocation, showBio: !!body.privacy.showBio };
        }
        return { ok: true };
      }

      if (action === "saveSettings") {
        user.settings = { ...(user.settings||{}), ...(body.settings && typeof body.settings === "object" ? body.settings : {}) };
        return { ok: true };
      }

      if (action === "createPost") {
        const title = clean(body.title, 60);
        const content = clean(body.body, 1000);
        const tags = Array.isArray(body.tags) ? body.tags.map(t=>clean(t,20)).filter(Boolean).slice(0,8) : [];
        const acceptedRules = !!body.acceptedRules;
        if (!acceptedRules) return { error: "請先勾選並了解發文規則。" };
        if (!title || !content) return { error: "請填寫標題與內容。" };
        const media = Array.isArray(body.media) ? body.media.slice(0,4).map(m=>({type: clean(m.type,20), url: clean(m.url,1000), name: clean(m.name,100)})).filter(m=>m.url) : [];
        const post = { id: randomUUID(), authorUserId: user.id, title, body: content, tags, media, status: "pending", reason: "", ts: Date.now(), likes: [], comments: [] };
        data.posts.unshift(post);
        user.history = Array.isArray(user.history) ? user.history : [];
        user.history.unshift({ type:"post_submit", postId: post.id, title: post.title, ts: Date.now() });
        return { ok: true, postId: post.id };
      }

      if (action === "toggleLike") {
        const postId = clean(body.postId, 80);
        const p = data.posts.find(x=>x.id===postId && x.status==="approved");
        if (!p) return { error: "找不到貼文。" };
        p.likes = Array.isArray(p.likes)?p.likes:[];
        user.likedPosts = Array.isArray(user.likedPosts)?user.likedPosts:[];
        const i = p.likes.indexOf(user.id);
        if (i >= 0) { p.likes.splice(i,1); user.likedPosts = user.likedPosts.filter(id=>id!==postId); }
        else { p.likes.push(user.id); if(!user.likedPosts.includes(postId)) user.likedPosts.push(postId); }
        return { ok: true };
      }

      if (action === "toggleFav") {
        const postId = clean(body.postId, 80);
        user.favPosts = Array.isArray(user.favPosts)?user.favPosts:[];
        const i = user.favPosts.indexOf(postId);
        if (i>=0) user.favPosts.splice(i,1); else user.favPosts.push(postId);
        return { ok: true };
      }

      if (action === "addComment") {
        const postId = clean(body.postId, 80);
        const text = clean(body.text, 300);
        const p = data.posts.find(x=>x.id===postId && x.status==="approved");
        if (!p) return { error: "找不到貼文。" };
        if (!text) return { error: "請輸入留言。" };
        p.comments = Array.isArray(p.comments)?p.comments:[];
        p.comments.push({ id: randomUUID(), userId: user.id, text, ts: Date.now() });
        return { ok: true };
      }

      if (action === "deletePost") {
        const postId = clean(body.postId, 80);
        const idx = data.posts.findIndex(x=>x.id===postId);
        if (idx < 0) return { error: "找不到貼文。" };
        const p = data.posts[idx];
        if (p.authorUserId !== user.id && !isAdmin(user.role)) return { error: "沒有權限。" };
        data.posts.splice(idx,1);
        return { ok: true };
      }

      if (action === "sendChat") {
        const scope = clean(body.scope, 20); // official|group|direct
        const roomId = clean(body.roomId, 120);
        const text = clean(body.text, 1000);
        const mediaUrl = clean(body.mediaUrl, 1000);
        const mediaType = clean(body.mediaType, 30);
        const replyTo = body.replyTo && typeof body.replyTo === "object" ? {
          id: clean(body.replyTo.id, 120),
          name: clean(body.replyTo.name, 40),
          text: clean(body.replyTo.text, 120)
        } : null;
        if (!text && !mediaUrl) return { error: "請輸入訊息或選擇媒體。" };
        const msg = { id: randomUUID(), userId: user.id, name: user.name, text, ts: Date.now() };
        if (mediaUrl) msg.media = { url: mediaUrl, type: mediaType || "image" };
        if (replyTo && replyTo.id) msg.replyTo = replyTo;
        if (scope === "official") {
          const room = data.chats.official[roomId];
          if (!room) return { error: "找不到聊天室。" };
          room.messages = Array.isArray(room.messages)?room.messages:[];
          room.messages.push(msg);
          if (room.messages.length > 500) room.messages = room.messages.slice(-500);
          return { ok: true };
        }
        if (scope === "group") {
          const g = data.chats.groups.find(x=>x.id===roomId);
          if (!g) return { error: "找不到群組。" };
          if (!(g.memberIds||[]).includes(user.id) && !isAdmin(user.role)) return { error: "你不是群組成員。" };
          g.messages = Array.isArray(g.messages)?g.messages:[];
          g.messages.push(msg);
          if (g.messages.length > 500) g.messages = g.messages.slice(-500);
          return { ok: true };
        }
        if (scope === "direct") {
          const d = data.chats.direct.find(x=>x.id===roomId);
          if (!d) return { error: "找不到私訊。" };
          if (d.a !== user.id && d.b !== user.id) return { error: "沒有權限。" };
          d.messages = Array.isArray(d.messages)?d.messages:[];
          d.messages.push(msg);
          if (d.messages.length > 500) d.messages = d.messages.slice(-500);
          return { ok: true };
        }
        return { error: "不支援的聊天類型。" };
      }

      if (action === "unsendChat") {
        const scope = clean(body.scope, 20);
        const roomId = clean(body.roomId, 120);
        const msgId = clean(body.msgId, 120);
        let room = null;
        if (scope === "official") room = data.chats.official[roomId];
        else if (scope === "group") room = data.chats.groups.find(x=>x.id===roomId);
        else if (scope === "direct") room = data.chats.direct.find(x=>x.id===roomId);
        if (!room) return { error: "找不到聊天室。" };
        const m = (room.messages||[]).find(x=>x.id===msgId);
        if (!m) return { error: "找不到訊息。" };
        if (m.userId !== user.id && !isAdmin(user.role)) return { error: "只能收回自己的訊息。" };
        m.text = "（已收回訊息）";
        m.media = null;
        m.unsent = true;
        return { ok: true };
      }

      if (action === "applyTester") {
        const reason = clean(body.reason, 300);
        if (reason.length < 5) return { error: "請輸入至少 5 字的申請原因。" };
        const existing = data.testerApplications.find(a=>a.userId===user.id && a.status==="pending");
        if (existing) return { error: "你已送出申請，請等待審核。" };
        if (["tester","admin","chief_admin","developer","owner"].includes(user.role)) return { error: "你已具備測試員或更高權限。" };
        data.testerApplications.push({ id: uid("ta"), userId: user.id, name: user.name, email: user.email||"", reason, status:"pending", ts: Date.now() });
        return { ok:true };
      }

      if (action === "reviewTester") {
        if (!isAdmin(user.role)) return { error: "沒有權限。" };
        const id = clean(body.id, 120);
        const approve = !!body.approve;
        const app = data.testerApplications.find(a=>a.id===id);
        if (!app) return { error: "找不到申請。" };
        app.status = approve ? "approved" : "rejected";
        app.reviewedBy = user.id;
        app.reviewedAt = Date.now();
        if (approve) {
          const target = data.users.find(u=>u.id===app.userId);
          if (target && roleRank(target.role) < roleRank("tester")) target.role = "tester";
        }
        return { ok:true };
      }

      if (action === "createGroup") {
        const name = clean(body.name, 30);
        if (!name) return { error: "請輸入群組名稱。" };
        const memberIds = Array.isArray(body.memberIds) ? body.memberIds.filter(id=>data.users.some(u=>u.id===id)) : [];
        if (!memberIds.includes(user.id)) memberIds.push(user.id);
        const g = { id: randomUUID(), name, desc: clean(body.desc, 60), ownerId: user.id, memberIds, messages: [], mutedBy: [], hiddenBy: [], ts: Date.now() };
        data.chats.groups.push(g);
        return { ok: true, groupId: g.id };
      }

      if (action === "toggleChatMute" || action === "toggleChatHide") {
        const scope = clean(body.scope, 20);
        const roomId = clean(body.roomId, 120);
        const key = action === "toggleChatMute" ? "mutedBy" : "hiddenBy";
        let room = null;
        if (scope === "official") room = data.chats.official[roomId];
        if (scope === "group") room = data.chats.groups.find(x=>x.id===roomId);
        if (!room) return { error: "找不到聊天室。" };
        if (action === "toggleChatHide" && scope === "official") return { error: "官方群組無法隱藏。" };
        room[key] = Array.isArray(room[key]) ? room[key] : [];
        const i = room[key].indexOf(user.id);
        if (i>=0) room[key].splice(i,1); else room[key].push(user.id);
        return { ok: true };
      }

      if (action === "startDirect") {
        const otherId = clean(body.otherId, 120);
        if (!otherId || otherId === user.id) return { error: "對象無效。" };
        if (!data.users.find(u=>u.id===otherId)) return { error: "找不到成員。" };
        let d = data.chats.direct.find(x => (x.a===user.id && x.b===otherId) || (x.a===otherId && x.b===user.id));
        if (!d) { d = { id: randomUUID(), a: user.id, b: otherId, messages: [], ts: Date.now() }; data.chats.direct.push(d); }
        return { ok: true, directId: d.id };
      }

      if (action === "addFriend") {
        // simple friend requestless friend list in user.settings for now
        const otherId = clean(body.otherId, 120);
        if (!otherId || otherId===user.id) return { error: "對象無效。" };
        user.friends = Array.isArray(user.friends) ? user.friends : [];
        if (!user.friends.includes(otherId)) user.friends.push(otherId);
        return { ok: true };
      }

      if (action === "createPlace") {
        const name = clean(body.name, 40);
        const desc = clean(body.desc, 500);
        const mapUrl = clean(body.mapUrl, 500);
        if (!name || !desc) return { error: "請填寫景點名稱與介紹。" };
        data.places.unshift({ id: randomUUID(), name, desc, mapUrl, cover: clean(body.cover, 1000), status:"pending", reason:"", ts: Date.now(), authorUserId: user.id, rating:0, ratingCount:0, comments:[] });
        return { ok: true };
      }

      if (action === "reviewPlace") {
        const placeId = clean(body.placeId, 120);
        const rating = Math.max(1, Math.min(5, Number(body.rating)||0));
        const text = clean(body.text, 300);
        const p = data.places.find(x=>x.id===placeId && x.status==="approved");
        if (!p) return { error: "找不到景點。" };
        p.comments = Array.isArray(p.comments)?p.comments:[];
        p.comments.push({ id: randomUUID(), userId:user.id, name:user.name, rating, text, ts: Date.now() });
        const sum = p.comments.reduce((n,c)=>n+(Number(c.rating)||0),0);
        p.ratingCount = p.comments.length;
        p.rating = p.ratingCount ? +(sum/p.ratingCount).toFixed(1) : 0;
        return { ok: true };
      }

      // Admin actions
      if (action === "adminSetSite") {
        if (!isAdmin(user.role)) return { error: "沒有權限。", status: 403 };
        data.settings.siteOpen = !!body.siteOpen;
        data.settings.siteClosedReason = clean(body.siteClosedReason, 200);
        const cd = body.countdown && typeof body.countdown === "object" ? body.countdown : {};
        data.settings.countdown = {
          enabled: !!cd.enabled,
          target: clean(cd.target, 40),
          label: clean(cd.label, 60)
        };
        return { ok: true };
      }

      if (action === "adminAnnounce") {
        if (!isAdmin(user.role)) return { error: "沒有權限。", status: 403 };
        const title = clean(body.title, 60);
        const content = clean(body.body, 1000);
        if (!title || !content) return { error: "請填寫公告標題與內容。" };
        data.announcements.unshift({ id: randomUUID(), title, body: content, ts: Date.now(), authorName: user.name });
        return { ok: true };
      }

      if (action === "adminReview") {
        if (!isAdmin(user.role)) return { error: "沒有權限。", status: 403 };
        const kind = clean(body.kind, 20); // post|place
        const id = clean(body.id, 120);
        const approve = !!body.approve;
        const reason = clean(body.reason, 200);
        if (kind === "post") {
          const p = data.posts.find(x=>x.id===id);
          if (!p) return { error: "找不到項目。" };
          p.status = approve ? "approved" : "rejected";
          p.reason = approve ? "" : reason;
          const owner = data.users.find(u=>u.id===p.authorUserId);
          if (owner) {
            owner.history = Array.isArray(owner.history)?owner.history:[];
            owner.history.unshift({ type:"post_review", postId:p.id, title:p.title, status:p.status, reason:p.reason, ts:Date.now() });
          }
          return { ok: true };
        }
        if (kind === "place") {
          const p = data.places.find(x=>x.id===id);
          if (!p) return { error: "找不到項目。" };
          p.status = approve ? "approved" : "rejected";
          p.reason = approve ? "" : reason;
          return { ok: true };
        }
        return { error: "未知審核類型。" };
      }

      if (action === "adminSetRole") {
        if (!isAdmin(user.role)) return { error: "沒有權限。", status: 403 };
        const targetId = clean(body.userId, 120);
        const role = clean(body.role, 30);
        const target = data.users.find(u=>u.id===targetId);
        if (!target) return { error: "找不到成員。" };
        if (!ROLES.includes(role)) return { error: "身分組無效。" };
        // only owner can assign owner/developer/chief_admin? keep simple: chief_admin+ can assign up to admin/tester/visitor; owner can assign all
        if (roleRank(role) >= roleRank(user.role) && user.role !== "owner") return { error: "權限不足。" };
        if (target.email === OWNER_EMAIL) target.role = "owner";
        else target.role = role;
        return { ok: true };
      }

      if (action === "report") {
        const targetType = clean(body.targetType, 20);
        const targetId = clean(body.targetId, 120);
        const reason = clean(body.reason, 200);
        if (!targetType || !targetId) return { error: "檢舉對象無效。" };
        data.reports = Array.isArray(data.reports) ? data.reports : [];
        data.reports.unshift({
          id: randomUUID(), reporterId: user.id, reporterName: user.name || "",
          targetType, targetId, reason, status: "pending", ts: Date.now()
        });
        return { ok: true };
      }

      if (action === "supportMessage") {
        const text = clean(body.text, 1000);
        if (!text) return { error: "請輸入訊息。" };
        data.support = Array.isArray(data.support) ? data.support : [];
        let thread = data.support.find(t => t.userId === user.id);
        if (!thread) { thread = { id: randomUUID(), userId: user.id, name: user.name || "", email: user.email || "", messages: [], status: "open", ts: Date.now() }; data.support.push(thread); }
        thread.messages.push({ id: randomUUID(), from: "user", name: user.name || "", text, ts: Date.now() });
        thread.updatedAt = Date.now();
        thread.status = "open";
        return { ok: true };
      }

      if (action === "adminSupportReply") {
        if (!isAdmin(user.role)) return { error: "沒有權限。", status: 403 };
        const threadId = clean(body.threadId, 120);
        const text = clean(body.text, 1000);
        const t = (data.support||[]).find(x=>x.id===threadId);
        if (!t) return { error: "找不到客服對話。" };
        if (!text) return { error: "請輸入回覆。" };
        t.messages.push({ id: randomUUID(), from: "admin", name: user.name || "客服", text, ts: Date.now() });
        t.updatedAt = Date.now();
        t.status = "replied";
        return { ok: true };
      }

      if (action === "adminReportAction") {
        if (!isAdmin(user.role)) return { error: "沒有權限。", status: 403 };
        const reportId = clean(body.reportId, 120);
        const status = clean(body.status, 20); // approved/rejected/resolved
        const r = (data.reports||[]).find(x=>x.id===reportId);
        if (!r) return { error: "找不到檢舉。" };
        r.status = status || "resolved";
        r.handledBy = user.id;
        r.handledAt = Date.now();
        return { ok: true };
      }

      return { error: "不支援的操作。" };
    });

    if (result.error) return send(res, result.status || 400, { error: result.error, ...(result.extra||{}) });
    const data = result.data;
    // if auth action returned token, include it
    // We need token from mutate; easier re-read pattern: mutate returns object but we didn't capture.
    // Simpler: handle auth separately above? We didn't. So recompute: for register/login we stored token in sessions last entry for user.
    let user = getSessionUser(data, req, body);
    // attach token for login/register/supabaseAuth
    let tokenOut = null;
    if (action === "register" || action === "login" || action === "supabaseAuth") {
      const email = clean(body.email, 100).toLowerCase();
      let u = null;
      if (email) u = data.users.find(x=>x.email.toLowerCase()===email);
      if (!u && user) u = data.users.find(x=>x.id===user.id);
      if (!u && action === "supabaseAuth") {
        const s = [...data.sessions].reverse()[0];
        if (s) { tokenOut = s.token; u = data.users.find(x=>x.id===s.userId) || null; }
      }
      if (u && !tokenOut) {
        const s = [...data.sessions].reverse().find(x=>x.userId===u.id);
        if (s) tokenOut = s.token;
      }
      if (!user && tokenOut) {
        const s = data.sessions.find(x=>x.token===tokenOut);
        if (s) user = data.users.find(x=>x.id===s.userId) || null;
      }
    }
    return send(res, 200, { ok: true, token: tokenOut, ...sanitizeForUser(data, user) });
  } catch (e) {
    const msg = String(e && e.message || e);
    const detail = String(e && e.stack || msg);
    const hint = /supabase/i.test(msg) ? "請確認 Supabase app_store 資料表與 RLS 政策已建立" : undefined;
    return send(res, 502, { error: "伺服器錯誤：" + msg, detail, hint, action: String((req && req.url) || "") });
  }
};
