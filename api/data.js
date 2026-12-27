"use strict";
/* 汐止匿名版 API v2（Supabase app_store JSON 儲存） */
const { createHash, randomUUID } = require("crypto");

const STORE_KEY = "board-data";
const ROLES = ["owner", "developer", "chief_admin", "admin", "tester", "visitor"];
const ROLE_RANK = { owner: 6, developer: 5, chief_admin: 4, admin: 3, tester: 2, visitor: 1 };
const GAMES = ["chess", "go", "draw", "connect6"];
const OWNER_EMAIL = "xizhong.1968@gmail.com";
const SUPABASE_URL = (process.env.SUPABASE_URL || "https://hddjyfletidspkehpzfk.supabase.co").replace(/\/$/, "");
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || "sb_publishable_JnTUGKod_QP7KkFJuXEHNA_wMhYVNE8";

function nowIso() { return new Date().toISOString(); }
function uid(prefix = "U") { return prefix + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase(); }
function hashPass(pass, salt) { return createHash("sha256").update(String(salt) + ":" + String(pass)).digest("hex"); }
function makeToken() { return randomUUID() + randomUUID().replace(/-/g, ""); }
function clean(v, max) { return typeof v === "string" ? v.trim().slice(0, max) : ""; }
function cleanUrl(v, max = 1000) {
  if (typeof v !== "string") return "";
  const s = v.trim();
  return /^https?:\/\/[^\s"'<>]+$/i.test(s) ? s.slice(0, max) : "";
}
function okEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }
function roleRank(role) { return ROLE_RANK[role] || 0; }
function isAdmin(role) { return roleRank(role) >= 3; }

function empty() {
  return {
    updatedAt: null,
    users: [],
    sessions: [],
    posts: [],
    testerApplications: [],
    support: [],
    chats: {
      official: {
        xiyu: { id: "xiyu", name: "汐雨閒聊室", desc: "汐止日常閒聊", messages: [], mutedBy: [] },
        foodie: { id: "foodie", name: "吃貨交換所", desc: "汐止美食分享", messages: [], mutedBy: [] }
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
  if (!d.chats.official || typeof d.chats.official !== "object") d.chats.official = empty().chats.official;
  for (const [id, def] of Object.entries(empty().chats.official)) {
    if (!d.chats.official[id]) d.chats.official[id] = def;
    const r = d.chats.official[id];
    r.messages = Array.isArray(r.messages) ? r.messages : [];
    r.mutedBy = Array.isArray(r.mutedBy) ? r.mutedBy : [];
    if (!r.name) r.name = def.name;
    if (!r.desc) r.desc = def.desc;
  }
  d.chats.groups = Array.isArray(d.chats.groups) ? d.chats.groups : [];
  d.chats.groups.forEach(g => {
    g.messages = Array.isArray(g.messages) ? g.messages : [];
    g.memberIds = Array.isArray(g.memberIds) ? g.memberIds : [];
    g.mutedBy = Array.isArray(g.mutedBy) ? g.mutedBy : [];
    g.hiddenBy = Array.isArray(g.hiddenBy) ? g.hiddenBy : [];
  });
  d.chats.direct = Array.isArray(d.chats.direct) ? d.chats.direct : [];
  d.chats.direct.forEach(x => {
    x.messages = Array.isArray(x.messages) ? x.messages : [];
    x.mutedBy = Array.isArray(x.mutedBy) ? x.mutedBy : [];
    x.hiddenBy = Array.isArray(x.hiddenBy) ? x.hiddenBy : [];
  });
  d.places = Array.isArray(d.places) ? d.places : [];
  d.announcements = Array.isArray(d.announcements) ? d.announcements : [];
  d.reports = Array.isArray(d.reports) ? d.reports : [];
  d.testerApplications = Array.isArray(d.testerApplications) ? d.testerApplications : [];
  d.support = Array.isArray(d.support) ? d.support : [];
  d.settings = d.settings && typeof d.settings === "object" ? d.settings : empty().settings;
  if (!d.settings.countdown) d.settings.countdown = { enabled: false, target: "", label: "" };
  d.games = d.games && typeof d.games === "object" ? d.games : empty().games;
  if (!d.games.leaderboard || typeof d.games.leaderboard !== "object") d.games.leaderboard = { chess: {}, go: {}, draw: {}, connect6: {} };
  for (const g of GAMES) {
    if (!d.games.leaderboard[g] || typeof d.games.leaderboard[g] !== "object") d.games.leaderboard[g] = {};
  }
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
function send(res, code, obj) {
  headers(res);
  res.statusCode = code;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(obj));
}

async function sbFetch(path, init = {}) {
  const res = await fetch(SUPABASE_URL + path, {
    ...init,
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: "Bearer " + SUPABASE_ANON_KEY,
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
  if (!r.ok) throw new Error("Supabase 讀取失敗：" + r.status + " " + (r.text || "").slice(0, 160));
  const row = Array.isArray(r.json) ? r.json[0] : null;
  if (!row || !row.value) return empty();
  return normalize(row.value);
}
async function writeStore(data) {
  const payload = { key: STORE_KEY, value: data, updated_at: new Date().toISOString() };
  const r = await sbFetch(`/rest/v1/app_store?on_conflict=key`, {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(payload)
  });
  if (!r.ok) throw new Error("Supabase 寫入失敗：" + r.status + " " + (r.text || "").slice(0, 160));
}

function getGeo(req) {
  const country = clean(req.headers["x-vercel-ip-country"] || "", 40);
  const rawCity = clean(req.headers["x-vercel-ip-city"] || "", 60);
  const region = clean(req.headers["x-vercel-ip-country-region"] || "", 40);
  const countryMap = { TW: "台灣", US: "美國", JP: "日本", HK: "香港", CN: "中國", KR: "韓國", SG: "新加坡", MY: "馬來西亞", PH: "菲律賓", TH: "泰國", VN: "越南" };
  const twCityMap = {
    Taipei: "台北市", "New Taipei": "新北市", "New Taipei City": "新北市", Banqiao: "新北市", Xizhi: "新北市", Zhonghe: "新北市", Yonghe: "新北市", Xindian: "新北市", Sanchong: "新北市", Luzhou: "新北市", Xinzhuang: "新北市", Tucheng: "新北市", Shulin: "新北市", Sanxia: "新北市", Linkou: "新北市", Tamsui: "新北市", Danshui: "新北市", Taoyuan: "桃園市", Zhongli: "桃園市", Hsinchu: "新竹市", Zhubei: "新竹縣", Miaoli: "苗栗縣", Taichung: "台中市", Changhua: "彰化縣", Nantou: "南投縣", Yunlin: "雲林縣", Chiayi: "嘉義市", Pingtung: "屏東縣", Yilan: "宜蘭縣", Hualien: "花蓮縣", Taitung: "台東縣", Keelung: "基隆市", Tainan: "台南市", Kaohsiung: "高雄市", Penghu: "澎湖縣", Kinmen: "金門縣", Matsu: "連江縣"
  };
  let cityName = rawCity;
  try { cityName = decodeURIComponent(rawCity); } catch {}
  if (country === "TW") return twCityMap[cityName] || twCityMap[region] || (cityName && /^[\u4e00-\u9fff]+$/.test(cityName) ? cityName : "") || "台灣";
  return countryMap[country] || country || "未知";
}

function publicUser(u) {
  const p = u.privacy || {};
  return {
    id: u.id,
    uid: u.uid,
    name: u.name || "成員",
    bio: p.showBio === false ? "" : (u.bio || ""),
    avatar: u.avatar || "",
    banner: u.banner || "",
    role: u.role || "visitor",
    location: p.showLocation === false ? "不公開" : (u.location || "未知"),
    badges: Array.isArray(u.badges) ? u.badges : [],
    createdAt: u.createdAt || null
  };
}
function selfUser(u) {
  return {
    ...publicUser(u),
    email: u.email || "",
    privacy: { showLocation: true, showBio: true, dmFrom: "everyone", ...(u.privacy || {}) },
    settings: u.settings || {},
    likedPosts: Array.isArray(u.likedPosts) ? u.likedPosts : [],
    favPosts: Array.isArray(u.favPosts) ? u.favPosts : [],
    friends: Array.isArray(u.friends) ? u.friends : [],
    history: Array.isArray(u.history) ? u.history : [],
    blockedUsers: Array.isArray(u.blockedUsers) ? u.blockedUsers : [],
    inventory: Array.isArray(u.inventory) ? u.inventory : [],
    equipped: (u.equipped && typeof u.equipped === 'object') ? u.equipped : { frame: u.frame || "", bio_effect: u.bioEffect || "" },
    notifications: Array.isArray(u.notifications) ? u.notifications.slice(0, 50) : [],
    status: u.status || "active",
    deletionRequestedAt: u.deletionRequestedAt || 0,
    appeal: u.appeal || null
  };
}

function getSessionUser(data, req, body) {
  const token = clean((req.headers.authorization || "").replace(/^Bearer\s+/i, ""), 200) || clean(body && body.token, 200);
  if (!token) return null;
  const s = data.sessions.find(x => x.token === token);
  if (!s) return null;
  return data.users.find(x => x.id === s.userId) || null;
}

function pushSession(data, user) {
  const token = makeToken();
  data.sessions.push({ token, userId: user.id, createdAt: nowIso() });
  data.sessions = data.sessions
    .filter(s => s.userId !== user.id || s.token === token || (Date.now() - new Date(s.createdAt || 0).getTime() < 1000 * 60 * 60 * 24 * 30))
    .slice(-800);
  return token;
}

function mapMessages(messages, uid) {
  return (messages || []).slice(-200).map(m => ({
    id: m.id, userId: m.userId, name: m.name, text: m.text, ts: m.ts,
    mine: uid ? m.userId === uid : false,
    media: m.media || null, replyTo: m.replyTo || null, unsent: !!m.unsent
  }));
}

function sanitizeForUser(data, user) {
  const uidValue = user ? user.id : null;
  const isAdm = !!(user && isAdmin(user.role));

  const visiblePosts = data.posts
    .filter(p => p.status === "approved" || (uidValue && p.authorUserId === uidValue) || isAdm)
    .sort((a, b) => (b.ts || 0) - (a.ts || 0))
    .map(p => {
      const author = data.users.find(u=>u.id===p.authorUserId);
      const anonymous = p.anonymous !== false;
      const showName = !anonymous;
      return {
      id: p.id,
      nickname: anonymous ? "匿名用戶" : ((author&&author.name)||"成員"),
      authorName: showName ? ((author&&author.name)||"成員") : "",
      anonymous,
      title: p.title, body: p.body, tags: p.tags || [], media: p.media || [],
      ts: p.ts, status: p.status, reason: p.reason || "",
      likes: Array.isArray(p.likes) ? p.likes.length : 0,
      liked: uidValue ? !!(Array.isArray(p.likes) && p.likes.includes(uidValue)) : false,
      fav: uidValue ? (Array.isArray(user.favPosts) && user.favPosts.includes(p.id)) : false,
      mine: uidValue ? p.authorUserId === uidValue : false,
      canDelete: uidValue ? (p.authorUserId === uidValue || isAdm) : false,
      comments: (p.comments || []).map(c => ({
        id: c.id, nickname: "匿名用戶", text: c.text, ts: c.ts,
        mine: uidValue ? c.userId === uidValue : false,
        canDelete: uidValue ? (c.userId === uidValue || isAdm) : false
      }))
    }; });

  const announcements = [...data.announcements].sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 100).map(a => ({
    id: a.id, title: a.title, body: a.body, ts: a.ts, authorName: a.authorName || "管理員"
  }));

  const places = [...data.places].sort((a, b) => (b.ts || 0) - (a.ts || 0)).map(p => ({
    id: p.id, name: p.name, desc: p.desc, mapUrl: p.mapUrl || "", cover: p.cover || "",
    status: p.status || "approved", reason: p.reason || "", ts: p.ts,
    rating: p.rating || 0, ratingCount: p.ratingCount || 0,
    comments: (p.comments || []).map(c => ({ id: c.id, name: c.name || "成員", text: c.text || "", ts: c.ts, rating: c.rating || 0 })),
    mine: uidValue ? p.authorUserId === uidValue : false
  })).filter(p => p.status === "approved" || p.mine || isAdm);

  const friendIds = new Set(Array.isArray(user?.friends) ? user.friends : []);
  const myReqOut = new Set((user&&user.friendRequests&&user.friendRequests.out)||[]);
  const myReqIn = new Set((user&&user.friendRequests&&user.friendRequests.in)||[]);
  const myBlocked = new Set((user&&user.blockedUsers)||[]);
  const members = data.users
    .filter(u => (u.status||"active") !== "deleted")
    .map(u => ({
      ...publicUser(u),
      friend: !!uidValue && friendIds.has(u.id),
      friendStatus: !uidValue ? "none" : (friendIds.has(u.id) ? "friends" : (myReqOut.has(u.id) ? "pending_out" : (myReqIn.has(u.id) ? "pending_in" : "none"))),
      blocked: !!uidValue && myBlocked.has(u.id),
      isMe: !!uidValue && u.id===uidValue
    }));

  const official = {};
  for (const k of Object.keys(data.chats.official || {})) {
    const r = data.chats.official[k];
    official[k] = {
      id: r.id, name: r.name, desc: r.desc, official: true,
      muted: uidValue ? (r.mutedBy || []).includes(uidValue) : false,
      hidden: false,
      messages: mapMessages(r.messages, uidValue)
    };
  }

  const groups = (data.chats.groups || [])
    .filter(g => !uidValue || (g.memberIds || []).includes(uidValue) || isAdm)
    .filter(g => !uidValue || !(g.hiddenBy || []).includes(uidValue))
    .map(g => ({
      id: g.id, name: g.name, desc: g.desc || "群組", official: false, ownerId: g.ownerId,
      memberCount: (g.memberIds || []).length,
      muted: uidValue ? (g.mutedBy || []).includes(uidValue) : false,
      hidden: false,
      joinCode: (uidValue && (g.memberIds||[]).includes(uidValue)) ? (g.joinCode||"") : "",
      messages: mapMessages(g.messages, uidValue)
    }));

  const directs = (data.chats.direct || [])
    .filter(d => uidValue && (d.a === uidValue || d.b === uidValue))
    .filter(d => !(d.hiddenBy || []).includes(uidValue))
    .map(d => {
      const otherId = d.a === uidValue ? d.b : d.a;
      const other = data.users.find(u => u.id === otherId);
      return {
        id: d.id, otherId, name: other ? other.name : "成員", avatar: other ? (other.avatar || "") : "",
        muted: (d.mutedBy || []).includes(uidValue),
        hidden: false,
        request: !!d.request,
        requestAction: d.requestAction || "",
        requestBy: d.requestBy || "",
        messages: mapMessages(d.messages, uidValue)
      };
    });

  const leaderboard = {};
  for (const g of GAMES) {
    const scores = (data.games.leaderboard && data.games.leaderboard[g]) || {};
    leaderboard[g] = Object.entries(scores).map(([userId, score]) => {
      const u = data.users.find(x => x.id === userId);
      return { userId, name: u ? u.name : "成員", score: Number(score) || 0 };
    }).sort((a, b) => b.score - a.score).slice(0, 10);
  }

  const myApplications = user ? data.testerApplications.filter(a => a.userId === user.id).sort((a, b) => (b.ts || 0) - (a.ts || 0)) : [];
  const mySupportThread = user ? ((data.support || []).find(t => t.userId === user.id) || null) : null;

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
    myTesterApplication: myApplications[0] || null,
    mySupport: mySupportThread ? {
      id: mySupportThread.id, status: mySupportThread.status || "open", ts: mySupportThread.ts || null,
      updatedAt: mySupportThread.updatedAt || null,
      messages: Array.isArray(mySupportThread.messages) ? mySupportThread.messages : []
    } : null,
    admin: isAdm ? {
      users: data.users.map(u => ({ ...publicUser(u), email: u.email || "", status: u.status || "active", lastSeen: u.lastSeen || null })),
      reports: [...data.reports].sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 200),
      testerApplications: [...data.testerApplications].sort((a, b) => (a.status === "pending" ? 0 : 1) - (b.status === "pending" ? 0 : 1) || (b.ts || 0) - (a.ts || 0)).slice(0, 200),
      support: [...(data.support || [])].sort((a, b) => (b.updatedAt || b.ts || 0) - (a.updatedAt || a.ts || 0)).slice(0, 200),
      pendingPosts: data.posts.filter(p => p.status === "pending").sort((a, b) => (b.ts || 0) - (a.ts || 0)),
      pendingPlaces: data.places.filter(p => p.status === "pending").sort((a, b) => (b.ts || 0) - (a.ts || 0)),
      analytics: {
        totalUsers: data.users.length,
        totalPosts: data.posts.length,
        approvedPosts: data.posts.filter(p => p.status === "approved").length,
        pendingPosts: data.posts.filter(p => p.status === "pending").length,
        totalMessages: Object.values(data.chats.official || {}).reduce((n, r) => n + (r.messages || []).length, 0)
          + (data.chats.groups || []).reduce((n, g) => n + (g.messages || []).length, 0)
          + (data.chats.direct || []).reduce((n, d) => n + (d.messages || []).length, 0),
        totalPlaces: data.places.length,
        pendingPlaces: data.places.filter(p => p.status === "pending").length,
        totalAnnouncements: data.announcements.length
      }
    } : null
  };
}

async function mutate(mutator) {
  const data = await readStore();
  const out = await mutator(data);
  if (out && out.error) return { data, error: out.error, status: out.status || 400 };
  data.updatedAt = nowIso();
  await writeStore(data);
  return { data, extra: out || {} };
}

function findUser(data, id){ return (data.users||[]).find(u=>u.id===id) || null; }
function pushNotification(user, payload){
  if(!user) return;
  user.notifications = Array.isArray(user.notifications) ? user.notifications : [];
  const n = { id: randomUUID(), ts: Date.now(), read:false, type: clean((payload&&payload.type)||'info',40), title: clean((payload&&payload.title)||'通知',80), body: clean((payload&&payload.body)||'',500), reason: clean((payload&&payload.reason)||'',200) };
  user.notifications.unshift(n);
  if(user.notifications.length > 100) user.notifications = user.notifications.slice(0,100);
}
function logAudit(data, actor, action, targetType, targetId, targetName, note, meta){
  data.auditLogs = Array.isArray(data.auditLogs) ? data.auditLogs : [];
  data.auditLogs.unshift({
    id: randomUUID(), ts: Date.now(),
    actorUserId: (actor&&actor.id) || "", actorName: (actor&&actor.name) || (actor&&actor.email) || "system",
    action: clean(action||"",60), targetType: clean(targetType||"",40), targetId: clean(targetId||"",120),
    targetName: clean(targetName||"",120), note: clean(note||"",300), meta: meta && typeof meta==='object' ? meta : {}
  });
  if(data.auditLogs.length > 1000) data.auditLogs = data.auditLogs.slice(0,1000);
}
function pushAudit(data, actor, action, targetType, targetId, note, meta){
  return logAudit(data, actor, action, targetType, targetId, "", note || "", meta || {});
}

function shopCatalog(){
  const until = new Date('2027-01-20T23:59:59+08:00').getTime();
  return [
    { id:'frame-neon', type:'frame', name:'霓虹框', desc:'霓虹藍紫漸層頭像框', freeUntil:until, price:0 },
    { id:'frame-gold', type:'frame', name:'金色框', desc:'低調金色頭像框', freeUntil:until, price:0 },
    { id:'frame-sakura', type:'frame', name:'櫻花框', desc:'粉色櫻花感頭像框', freeUntil:until, price:0 },
    { id:'effect-glow', type:'bio_effect', name:'柔光簡介', desc:'簡介文字柔和發光效果', freeUntil:until, price:0 },
    { id:'effect-rainbow', type:'bio_effect', name:'彩虹簡介', desc:'簡介文字彩虹漸層效果', freeUntil:until, price:0 },
    { id:'effect-wave', type:'bio_effect', name:'波浪簡介', desc:'簡介文字輕微波浪感', freeUntil:until, price:0 }
  ];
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
        const chunks = [];
        for await (const ch of req) chunks.push(ch);
        try { body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"); } catch { body = {}; }
      }
    }
    const url = new URL(req.url, "http://localhost");
    const action = clean(body.action || url.searchParams.get("action") || "sync", 40);

    // 讀取目前狀態（唯讀）
    if (req.method === "GET" || action === "sync") {
      const data = await readStore();
      const user = getSessionUser(data, req, body);
      return send(res, 200, sanitizeForUser(data, user));
    }

    if (req.method !== "POST") return send(res, 405, { error: "不支援的請求方式。" });

    const result = await mutate(async (data) => {
      const geo = getGeo(req);
      const user = getSessionUser(data, req, body);
      if (user) {
        user.lastSeen = nowIso();
        if (geo && geo !== "未知") user.location = geo;
        const ip = clean((req.headers["x-forwarded-for"] || req.headers["x-real-ip"] || req.headers["cf-connecting-ip"] || ""), 120).split(",")[0].trim();
        if (ip) user.lastIp = ip;
      }

      /* ---------- 帳號 ---------- */
      if (action === "register") {
        const name = clean(body.name, 20);
        const email = clean(body.email, 100).toLowerCase();
        const pass = String(body.password || "");
        if (!name) return { error: "請輸入暱稱。" };
        if (!okEmail(email)) return { error: "請輸入有效的 Email。" };
        if (pass.length < 8) return { error: "密碼至少 8 碼。" };
        if (!body.agree) return { error: "請先同意隱私權政策與免責條款。" };
        if (data.users.some(u => (u.email || "").toLowerCase() === email)) return { error: "這個 Email 已註冊。" };
        const salt = randomUUID();
        const u = {
          id: randomUUID(), uid: uid(), email, salt, passHash: hashPass(pass, salt),
          name, bio: "", avatar: "", banner: "", role: email === OWNER_EMAIL ? "owner" : "visitor",
          createdAt: nowIso(), lastSeen: nowIso(), location: geo,
          privacy: { showLocation: true, showBio: true },
          settings: {}, likedPosts: [], favPosts: [], friends: [], history: [], blockedUsers: [], status: "active"
        };
        data.users.push(u);
        const token = pushSession(data, u);
        return { ok: true, token, userId: u.id };
      }

      if (action === "login") {
        const email = clean(body.email, 100).toLowerCase();
        const pass = String(body.password || "");
        const u = data.users.find(x => (x.email || "").toLowerCase() === email);
        if (!u || !u.passHash || u.passHash !== hashPass(pass, u.salt)) return { error: "Email 或密碼錯誤。" };
        if (u.status === "banned") return { error: "此帳號目前無法使用。" };
        if (email === OWNER_EMAIL && u.role !== "owner") u.role = "owner";
        u.lastSeen = nowIso();
        if (geo && geo !== "未知") u.location = geo;
        const token = pushSession(data, u);
        return { ok: true, token, userId: u.id };
      }

      if (action === "supabaseAuth") {
        const accessToken = clean(body.accessToken, 4000);
        if (!accessToken) return { error: "缺少 Supabase 登入資訊。" };
        let su = null;
        try {
          const resp = await fetch(SUPABASE_URL.replace(/\/$/, "") + "/auth/v1/user", {
            headers: { apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + accessToken }
          });
          su = await resp.json().catch(() => null);
          if (!resp.ok || !su || !su.id) return { error: "Supabase 登入驗證失敗，請重新登入。" };
        } catch {
          return { error: "無法連線 Supabase 驗證服務，請稍後再試。" };
        }
        const email = clean(su.email || "", 100).toLowerCase();
        if (!email) return { error: "Supabase 帳號缺少 Email。" };
        const meta = (su.user_metadata && typeof su.user_metadata === "object") ? su.user_metadata : {};
        const name = clean(meta.name || meta.full_name || meta.display_name || meta.user_name || meta.preferred_username || email.split("@")[0], 20) || "使用者";
        let u = data.users.find(x => x.supabaseId === su.id || (email && (x.email || "").toLowerCase() === email));
        if (!u) {
          u = {
            id: randomUUID(), uid: uid(), supabaseId: su.id, email, salt: randomUUID(), passHash: "",
            name, bio: "", avatar: "", banner: "", role: email === OWNER_EMAIL ? "owner" : "visitor",
            createdAt: nowIso(), lastSeen: nowIso(), location: geo,
            privacy: { showLocation: true, showBio: true },
            settings: {}, likedPosts: [], favPosts: [], friends: [], history: [], blockedUsers: [], status: "active"
          };
          data.users.push(u);
        } else {
          u.supabaseId = su.id;
          u.email = email || u.email;
          u.name = u.name || name;
          if (email === OWNER_EMAIL && u.role !== "owner") u.role = "owner";
          u.lastSeen = nowIso();
          if (geo && geo !== "未知") u.location = geo;
        }
        if (u.status === "banned") return { error: "此帳號目前無法使用。", status: 403 };
        const token = pushSession(data, u);
        return { ok: true, token, userId: u.id };
      }

      if (action === "logout") {
        const token = clean((req.headers.authorization || "").replace(/^Bearer\s+/i, ""), 200) || clean(body.token, 200);
        data.sessions = data.sessions.filter(s => s.token !== token);
        return { ok: true };
      }

      // 以下操作都需要登入
      if (!user) return { error: "請先登入。", status: 401 };

      /* ---------- 個人檔案 ---------- */
      if (action === "updateProfile") {
        if (body.name !== undefined) {
          const name = clean(body.name, 20);
          if (!name) return { error: "暱稱不能空白。" };
          user.name = name;
        }
        if (body.bio !== undefined) user.bio = clean(body.bio, 160);
        if (typeof body.avatar === "string") {
          const raw = body.avatar.trim();
          const next = raw ? cleanUrl(raw, 1000) : "";
          if (raw && !next) return { error: "頭像圖片連結格式無效。" };
          user.avatar = next;
        }
        if (typeof body.banner === "string") {
          const raw = body.banner.trim();
          const next = raw ? cleanUrl(raw, 1000) : "";
          if (raw && !next) return { error: "橫幅圖片連結格式無效。" };
          user.banner = next;
        }
        if (body.privacy && typeof body.privacy === "object") {
          user.privacy = {
            ...(user.privacy || {}),
            showLocation: body.privacy.showLocation !== false,
            showBio: body.privacy.showBio !== false
          };
        }
        return { ok: true };
      }

      if (action === "saveSettings") {
        user.settings = { ...(user.settings || {}), ...(body.settings && typeof body.settings === "object" ? body.settings : {}) };
        return { ok: true };
      }

      /* ---------- 匿名版 ---------- */
      if (action === "createPost") {
        const title = clean(body.title, 60);
        const content = clean(body.body, 1000);
        const tags = Array.isArray(body.tags) ? body.tags.map(t => clean(t, 20)).filter(Boolean).slice(0, 8) : [];
        if (!body.acceptedRules) return { error: "請先勾選並了解發文規則。" };
        if (!title || !content) return { error: "請填寫標題與內容。" };
        const media = Array.isArray(body.media) ? body.media.slice(0, 4).map(m => {
          const url = cleanUrl(m && m.url, 1000);
          if (!url) return null;
          return { type: clean(m.type, 20) === "video" ? "video" : "image", url, name: clean(m.name, 100) };
        }).filter(Boolean) : [];
        const post = { id: randomUUID(), authorUserId: user.id, title, body: content, tags, media, status: "pending", reason: "", ts: Date.now(), likes: [], comments: [], anonymous: body.anonymous !== false };
        data.posts.unshift(post);
        user.history = Array.isArray(user.history) ? user.history : [];
        user.history.unshift({ type: "post_submit", postId: post.id, title: post.title, ts: Date.now() });
        if (user.history.length > 60) user.history = user.history.slice(0, 60);
        return { ok: true, postId: post.id };
      }

      if (action === "toggleLike") {
        const postId = clean(body.postId, 80);
        const p = data.posts.find(x => x.id === postId && x.status === "approved");
        if (!p) return { error: "找不到貼文。" };
        p.likes = Array.isArray(p.likes) ? p.likes : [];
        user.likedPosts = Array.isArray(user.likedPosts) ? user.likedPosts : [];
        const i = p.likes.indexOf(user.id);
        if (i >= 0) {
          p.likes.splice(i, 1);
          user.likedPosts = user.likedPosts.filter(id => id !== postId);
        } else {
          p.likes.push(user.id);
          if (!user.likedPosts.includes(postId)) user.likedPosts.push(postId);
        }
        return { ok: true, liked: i < 0, likes: p.likes.length };
      }

      if (action === "toggleFav") {
        const postId = clean(body.postId, 80);
        const p = data.posts.find(x => x.id === postId && x.status === "approved");
        if (!p) return { error: "找不到貼文。" };
        user.favPosts = Array.isArray(user.favPosts) ? user.favPosts : [];
        const i = user.favPosts.indexOf(postId);
        if (i >= 0) user.favPosts.splice(i, 1); else user.favPosts.push(postId);
        return { ok: true, fav: i < 0 };
      }

      if (action === "addComment") {
        const postId = clean(body.postId, 80);
        const text = clean(body.text, 300);
        const p = data.posts.find(x => x.id === postId && x.status === "approved");
        if (!p) return { error: "找不到貼文。" };
        if (!text) return { error: "請輸入留言。" };
        p.comments = Array.isArray(p.comments) ? p.comments : [];
        p.comments.push({ id: randomUUID(), userId: user.id, text, ts: Date.now() });
        return { ok: true };
      }

      if (action === "deleteComment") {
        const postId = clean(body.postId, 80);
        const commentId = clean(body.commentId, 80);
        const p = data.posts.find(x => x.id === postId);
        if (!p) return { error: "找不到貼文。" };
        const idx = (p.comments || []).findIndex(c => c.id === commentId);
        if (idx < 0) return { error: "找不到留言。" };
        const c = p.comments[idx];
        if (c.userId !== user.id && !isAdmin(user.role)) return { error: "沒有權限刪除這則留言。" };
        p.comments.splice(idx, 1);
        return { ok: true };
      }

      if (action === "deletePost") {
        const postId = clean(body.postId, 80);
        const idx = data.posts.findIndex(x => x.id === postId);
        if (idx < 0) return { error: "找不到貼文。" };
        const p = data.posts[idx];
        if (p.authorUserId !== user.id && !isAdmin(user.role)) return { error: "沒有權限。" };
        data.posts.splice(idx, 1);
        user.favPosts = (user.favPosts || []).filter(id => id !== postId);
        data.users.forEach(u => { if (Array.isArray(u.likedPosts)) u.likedPosts = u.likedPosts.filter(id => id !== postId); });
        return { ok: true };
      }

      /* ---------- 聊天 ---------- */
      if (action === "sendChat") {
        const scope = clean(body.scope, 20);
        const roomId = clean(body.roomId, 120);
        const text = clean(body.text, 1000);
        const rawMediaUrl = clean(body.mediaUrl, 1200);
        const mediaUrl = rawMediaUrl ? cleanUrl(rawMediaUrl, 1000) : "";
        const mediaType = clean(body.mediaType, 30) === "video" ? "video" : "image";
        const replyTo = body.replyTo && typeof body.replyTo === "object" ? {
          id: clean(body.replyTo.id, 120),
          name: clean(body.replyTo.name, 40),
          text: clean(body.replyTo.text, 120)
        } : null;
        if (!text && !mediaUrl) return { error: "請輸入訊息或選擇媒體。" };
        if (rawMediaUrl && !mediaUrl) return { error: "媒體連結格式無效。" };
        const msg = { id: randomUUID(), userId: user.id, name: user.name, text, ts: Date.now() };
        if (mediaUrl) msg.media = { url: mediaUrl, type: mediaType };
        if (replyTo && replyTo.id) msg.replyTo = replyTo;

        let room = null;
        if (scope === "official") {
          room = data.chats.official[roomId];
          if (!room) return { error: "找不到聊天室。" };
        } else if (scope === "group") {
          room = data.chats.groups.find(x => x.id === roomId);
          if (!room) return { error: "找不到群組。" };
          if (!(room.memberIds || []).includes(user.id) && !isAdmin(user.role)) return { error: "你不是群組成員。" };
        } else if (scope === "direct") {
          room = data.chats.direct.find(x => x.id === roomId);
          if (!room) return { error: "找不到私訊。" };
          if (room.a !== user.id && room.b !== user.id) return { error: "沒有權限。" };
          if (room.request && room.requestAction === "pending") return { error: "陌生訊息請求尚未被接受。" };
          if (room.request && room.requestAction === "rejected") return { error: "訊息請求已被拒絕。" };
        } else {
          return { error: "不支援的聊天類型。" };
        }
        room.messages = Array.isArray(room.messages) ? room.messages : [];
        room.messages.push(msg);
        if (room.messages.length > 500) room.messages = room.messages.slice(-500);
        return { ok: true, messageId: msg.id };
      }

      if (action === "unsendChat") {
        const scope = clean(body.scope, 20);
        const roomId = clean(body.roomId, 120);
        const msgId = clean(body.msgId, 120);
        let room = null;
        if (scope === "official") room = data.chats.official[roomId];
        else if (scope === "group") room = data.chats.groups.find(x => x.id === roomId);
        else if (scope === "direct") room = data.chats.direct.find(x => x.id === roomId);
        if (!room) return { error: "找不到聊天室。" };
        if (scope === "direct" && room.a !== user.id && room.b !== user.id) return { error: "沒有權限。" };
        const m = (room.messages || []).find(x => x.id === msgId);
        if (!m) return { error: "找不到訊息。" };
        if (m.userId !== user.id && !isAdmin(user.role)) return { error: "只能收回自己的訊息。" };
        m.text = "（已收回訊息）";
        m.media = null;
        m.unsent = true;
        return { ok: true };
      }

      if (action === "createGroup") {
        const name = clean(body.name, 30);
        if (!name) return { error: "請輸入群組名稱。" };
        const g = {
          id: randomUUID(), name, desc: clean(body.desc, 60) || "群組", ownerId: user.id,
          memberIds: [user.id], messages: [], mutedBy: [], hiddenBy: [], ts: Date.now(), joinCode: makeJoinCode()
        };
        data.chats.groups.push(g);
        logAudit(data,user,"create_group","group",g.id,g.name,"",{});
        return { ok: true, groupId: g.id, joinCode: g.joinCode };
      }
      if (action === "joinGroupCode") {
        if(!user) return { status:401, error:"請先登入。" };
        const code = clean(body.code,20).toUpperCase();
        const g = (data.chats.groups||[]).find(x => (x.joinCode||"").toUpperCase() === code);
        if(!g) return { error:"找不到此邀請碼對應的聊天室。" };
        g.memberIds = Array.isArray(g.memberIds)?g.memberIds:[];
        if(!g.memberIds.includes(user.id)) g.memberIds.push(user.id);
        logAudit(data,user,"join_group","group",g.id,g.name,"",{code});
        return { ok:true, groupId:g.id };
      }
      if (action === "leaveGroup") {
        if(!user) return { status:401, error:"請先登入。" };
        const groupId = clean(body.groupId||body.roomId,120);
        const g = (data.chats.groups||[]).find(x=>x.id===groupId);
        if(!g) return { error:"找不到群組。" };
        g.memberIds = (g.memberIds||[]).filter(id=>id!==user.id);
        if(g.ownerId===user.id && g.memberIds.length) g.ownerId = g.memberIds[0];
        if(!g.memberIds.length) data.chats.groups = (data.chats.groups||[]).filter(x=>x.id!==g.id);
        return { ok:true };
      }

      if (action === "toggleChatMute" || action === "toggleChatHide") {
        const scope = clean(body.scope, 20);
        const roomId = clean(body.roomId, 120);
        const key = action === "toggleChatMute" ? "mutedBy" : "hiddenBy";
        let room = null;
        if (scope === "official") room = data.chats.official[roomId];
        else if (scope === "group") room = data.chats.groups.find(x => x.id === roomId);
        else if (scope === "direct") room = data.chats.direct.find(x => x.id === roomId);
        if (!room) return { error: "找不到聊天室。" };
        if (scope === "direct" && room.a !== user.id && room.b !== user.id) return { error: "沒有權限。" };
        if (action === "toggleChatHide" && scope === "official") return { error: "官方群組無法隱藏。" };
        room[key] = Array.isArray(room[key]) ? room[key] : [];
        const i = room[key].indexOf(user.id);
        if (i >= 0) room[key].splice(i, 1); else room[key].push(user.id);
        return { ok: true, active: i < 0 };
      }

      if (action === "startDirect") {
        const otherId = clean(body.otherId, 120);
        if (!otherId || otherId === user.id) return { error: "對象無效。" };
        const other = data.users.find(u => u.id === otherId);
        if (!other) return { error: "找不到成員。" };
        if ((user.blockedUsers||[]).includes(otherId) || (other.blockedUsers||[]).includes(user.id)) return { error:"無法與已封鎖的使用者私訊。" };
        const isFriend = (user.friends||[]).includes(otherId);
        const dmFrom = (other.privacy && other.privacy.dmFrom) || "everyone";
        if (!isFriend && dmFrom === "nobody") return { error: "對方目前不接受陌生訊息。" };
        if (!isFriend && dmFrom === "friends") return { error: "對方只接受好友訊息。" };
        let d = data.chats.direct.find(x => (x.a === user.id && x.b === otherId) || (x.a === otherId && x.b === user.id));
        if (!d) {
          d = { id: randomUUID(), a: user.id, b: otherId, messages: [], mutedBy: [], hiddenBy: [], ts: Date.now(), request: !isFriend, requestBy: !isFriend ? user.id : "", requestAction: !isFriend ? "pending" : "accepted" };
          data.chats.direct.push(d);
          if(!isFriend) pushNotification(other,{type:"message_request", title:"新的陌生訊息請求", body:(user.name||"有人")+" 想傳訊息給你。"});
        }
        // 重新開啟私訊時，從隱藏名單移除
        d.hiddenBy = (d.hiddenBy || []).filter(id => id !== user.id);
        return { ok: true, directId: d.id, request: !!d.request && d.requestAction==="pending" };
      }

      if (action === "respondMessageRequest") {
        const directId = clean(body.directId || body.roomId, 120);
        const accept = !!body.accept;
        const d = (data.chats.direct||[]).find(x=>x.id===directId);
        if(!d || !(d.a===user.id || d.b===user.id)) return { error:"找不到私訊。" };
        if(!d.request || d.requestAction!=="pending") return { error:"此訊息請求已處理。" };
        if(d.requestBy === user.id) return { error:"請等待對方回覆。" };
        d.requestAction = accept ? "accepted" : "rejected";
        if(accept){
          pushNotification(findUser(data, d.requestBy), {type:"message_request_accepted", title:"訊息請求已被接受", body:(user.name||"對方")+" 已接受你的訊息請求。"});
        }
        pushAudit(data, user, accept?"accept_message_request":"reject_message_request", "direct", directId, "");
        return { ok:true };
      }

      if (action === "toggleFriend" || action === "addFriend" || action === "friendRequest") {
        const otherId = clean(body.otherId || body.userId, 120);
        if (!otherId || otherId === user.id) return { error: "對象無效。" };
        const target = data.users.find(u => u.id === otherId);
        if (!target) return { error: "找不到成員。" };
        user.friends = Array.isArray(user.friends) ? user.friends : [];
        target.friends = Array.isArray(target.friends) ? target.friends : [];
        user.friendRequests = user.friendRequests && typeof user.friendRequests==="object" ? user.friendRequests : {out:[],in:[]};
        target.friendRequests = target.friendRequests && typeof target.friendRequests==="object" ? target.friendRequests : {out:[],in:[]};
        user.friendRequests.out = Array.isArray(user.friendRequests.out)?user.friendRequests.out:[];
        user.friendRequests.in = Array.isArray(user.friendRequests.in)?user.friendRequests.in:[];
        target.friendRequests.out = Array.isArray(target.friendRequests.out)?target.friendRequests.out:[];
        target.friendRequests.in = Array.isArray(target.friendRequests.in)?target.friendRequests.in:[];
        if ((user.blockedUsers||[]).includes(otherId) || (target.blockedUsers||[]).includes(user.id)) return { error:"無法對已封鎖的使用者操作好友。" };
        if (user.friends.includes(otherId)) {
          user.friends = user.friends.filter(id=>id!==otherId);
          target.friends = target.friends.filter(id=>id!==user.id);
          user.friendRequests.out=user.friendRequests.out.filter(id=>id!==otherId); user.friendRequests.in=user.friendRequests.in.filter(id=>id!==otherId);
          target.friendRequests.out=target.friendRequests.out.filter(id=>id!==user.id); target.friendRequests.in=target.friendRequests.in.filter(id=>id!==user.id);
          return { ok:true, friend:false, status:"none" };
        }
        if (user.friendRequests.in.includes(otherId)) {
          user.friendRequests.in = user.friendRequests.in.filter(id=>id!==otherId);
          target.friendRequests.out = target.friendRequests.out.filter(id=>id!==user.id);
          if(!user.friends.includes(otherId)) user.friends.push(otherId);
          if(!target.friends.includes(user.id)) target.friends.push(user.id);
          pushNotification(target,{type:"friend", title:"好友申請已通過", body:(user.name||"有人")+" 已接受你的好友申請。"});
          logAudit(data,user,"friend_accept","user",target.id,target.name,"",{});
          return { ok:true, friend:true, status:"friends" };
        }
        if (user.friendRequests.out.includes(otherId)) return { ok:true, friend:false, status:"pending_out" };
        user.friendRequests.out.push(otherId);
        if(!target.friendRequests.in.includes(user.id)) target.friendRequests.in.push(user.id);
        pushNotification(target,{type:"friend", title:"新的好友申請", body:(user.name||"有人")+" 想加你為好友。"});
        logAudit(data,user,"friend_request","user",target.id,target.name,"",{});
        return { ok:true, friend:false, status:"pending_out" };
      }
      if (action === "friendRespond") {
        const otherId = clean(body.userId || body.otherId, 120);
        const accept = !!body.accept;
        const target = data.users.find(u=>u.id===otherId);
        if(!target) return { error:"找不到成員。" };
        user.friendRequests = user.friendRequests && typeof user.friendRequests==="object" ? user.friendRequests : {out:[],in:[]};
        target.friendRequests = target.friendRequests && typeof target.friendRequests==="object" ? target.friendRequests : {out:[],in:[]};
        user.friendRequests.in = (user.friendRequests.in||[]).filter(id=>id!==otherId);
        target.friendRequests.out = (target.friendRequests.out||[]).filter(id=>id!==user.id);
        if(accept){
          user.friends = Array.isArray(user.friends)?user.friends:[]; target.friends = Array.isArray(target.friends)?target.friends:[];
          if(!user.friends.includes(otherId)) user.friends.push(otherId);
          if(!target.friends.includes(user.id)) target.friends.push(user.id);
          pushNotification(target,{type:"friend", title:"好友申請已通過", body:(user.name||"有人")+" 已接受你的好友申請。"});
          logAudit(data,user,"friend_accept","user",target.id,target.name,"",{});
        } else {
          pushNotification(target,{type:"friend", title:"好友申請未通過", body:(user.name||"有人")+" 婉拒了你的好友申請。"});
          logAudit(data,user,"friend_reject","user",target.id,target.name,"",{});
        }
        return { ok:true };
      }

      if (action === "gameScore") {
        const game = clean(body.game, 20);
        if (!GAMES.includes(game)) return { error: "不支援的遊戲。" };
        const delta = Math.max(1, Math.min(50, Math.round(Number(body.delta) || 0)));
        if (!delta) return { error: "分數無效。" };
        if (!data.games.leaderboard[game]) data.games.leaderboard[game] = {};
        const prev = Number(data.games.leaderboard[game][user.id]) || 0;
        data.games.leaderboard[game][user.id] = prev + delta;
        return { ok: true, score: prev + delta, delta };
      }

      /* ---------- 景點 ---------- */
      if (action === "createPlace") {
        const name = clean(body.name, 40);
        const desc = clean(body.desc, 500);
        const rawMap = clean(body.mapUrl, 500);
        const mapUrl = rawMap ? cleanUrl(rawMap, 500) : "";
        if (!name || !desc) return { error: "請填寫景點名稱與介紹。" };
        if (rawMap && !mapUrl) return { error: "Google 地圖連結需以 https:// 開頭。" };
        const cover = body.cover ? cleanUrl(body.cover, 1000) : "";
        data.places.unshift({ id: randomUUID(), name, desc, mapUrl, cover, status: "pending", reason: "", ts: Date.now(), authorUserId: user.id, rating: 0, ratingCount: 0, comments: [] });
        return { ok: true };
      }

      if (action === "reviewPlace") {
        const placeId = clean(body.placeId, 120);
        const rating = Math.max(1, Math.min(5, Number(body.rating) || 0));
        const text = clean(body.text, 300);
        const p = data.places.find(x => x.id === placeId && x.status === "approved");
        if (!p) return { error: "找不到景點。" };
        if (!text) return { error: "請輸入評語。" };
        p.comments = Array.isArray(p.comments) ? p.comments : [];
        p.comments.push({ id: randomUUID(), userId: user.id, name: user.name, rating, text, ts: Date.now() });
        p.ratingCount = p.comments.length;
        p.rating = +(p.comments.reduce((n, c) => n + (Number(c.rating) || 0), 0) / p.ratingCount).toFixed(1);
        return { ok: true, rating: p.rating, ratingCount: p.ratingCount };
      }

      /* ---------- 測試員 ---------- */
      if (action === "applyTester") {
        const reason = clean(body.reason, 300);
        if (reason.length < 5) return { error: "請輸入至少 5 字的申請原因。" };
        if (["tester", "admin", "chief_admin", "developer", "owner"].includes(user.role)) return { error: "你已具備測試員或更高權限。" };
        if (data.testerApplications.some(a => a.userId === user.id && a.status === "pending")) return { error: "你已送出申請，請等待審核。" };
        data.testerApplications.push({ id: uid("TA"), userId: user.id, name: user.name, email: user.email || "", reason, status: "pending", ts: Date.now() });
        return { ok: true };
      }

      if (action === "reviewTester") {
        if (!isAdmin(user.role)) return { error: "沒有權限。", status: 403 };
        const id = clean(body.id, 120);
        const approve = !!body.approve;
        const app = data.testerApplications.find(a => a.id === id);
        if (!app) return { error: "找不到申請。" };
        app.status = approve ? "approved" : "rejected";
        app.reviewedBy = user.id;
        app.reviewedAt = Date.now();
        if (approve) {
          const target = data.users.find(u => u.id === app.userId);
          if (target && roleRank(target.role) < roleRank("tester")) target.role = "tester";
        }
        return { ok: true };
      }

      /* ---------- 管理員 ---------- */
      if (action === "adminSetSite") {
        if (!isAdmin(user.role)) return { error: "沒有權限。", status: 403 };
        const wasClosed = data.settings.siteOpen === false;
        data.settings.siteOpen = body.siteOpen !== false;
        data.settings.siteClosedReason = clean(body.siteClosedReason, 200);
        const cd = body.countdown && typeof body.countdown === "object" ? body.countdown : {};
        data.settings.countdown = {
          enabled: !!cd.enabled,
          target: clean(cd.target, 40),
          label: clean(cd.label, 60)
        };
        if (wasClosed && data.settings.siteOpen) {
          (data.users||[]).forEach(u=>pushNotification(u,{type:"site_reopen", title:"網站已重新開放", body:"維護已結束，網站已重新開放。", reason:""}));
          pushAudit(data, user, "site_reopen", "site", "site", "網站重新開放");
        } else if(!data.settings.siteOpen) {
          pushAudit(data, user, "site_close", "site", "site", data.settings.siteClosedReason||"關站");
        }
        return { ok: true };
      }

      if (action === "adminAnnounce") {
        if (!isAdmin(user.role)) return { error: "沒有權限。", status: 403 };
        const title = clean(body.title, 60);
        const content = clean(body.body, 1000);
        const image = clean(body.image || body.mediaUrl || "", 500);
        const video = clean(body.video || "", 500);
        if (image && !isSafeMediaUrl(image)) return { error: "公告圖片網址無效。" };
        if (video && !isSafeMediaUrl(video)) return { error: "公告影片網址無效。" };
        if (!title || (!content && !image && !video)) return { error: "請填寫公告標題與內容/圖片。" };
        data.announcements.unshift({ id: randomUUID(), title, body: content, image, video, ts: Date.now(), authorName: user.name });
        pushAudit(data, user, "announce", "announcement", data.announcements[0].id, title);
        return { ok: true };
      }

      if (action === "adminReview") {
        if (!isAdmin(user.role)) return { error: "沒有權限。", status: 403 };
        const kind = clean(body.kind, 20);
        const id = clean(body.id, 120);
        const approve = !!body.approve;
        const reason = clean(body.reason, 200);
        if (kind === "post") {
          const p = data.posts.find(x => x.id === id);
          if (!p) return { error: "找不到項目。" };
          p.status = approve ? "approved" : "rejected";
          p.reason = approve ? "" : reason;
          const owner = data.users.find(u => u.id === p.authorUserId);
          if (owner) {
            owner.history = Array.isArray(owner.history) ? owner.history : [];
            owner.history.unshift({ type: "post_review", postId: p.id, title: p.title, status: p.status, reason: p.reason, ts: Date.now() });
            if (owner.history.length > 60) owner.history = owner.history.slice(0, 60);
          }
          return { ok: true };
        }
        if (kind === "place") {
          const p = data.places.find(x => x.id === id);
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
        const target = data.users.find(u => u.id === targetId);
        if (!target) return { error: "找不到成員。" };
        if (!ROLES.includes(role)) return { error: "身分組無效。" };
        if (target.id === user.id) return { error: "不能變更自己的身分組。" };
        if (user.role !== "owner" && (roleRank(target.role) >= roleRank(user.role) || roleRank(role) >= roleRank(user.role))) {
          return { error: "權限不足，無法變更這個身分組。" };
        }
        target.role = (target.email || "").toLowerCase() === OWNER_EMAIL.toLowerCase() ? "owner" : role;
        return { ok: true };
      }

      if (action === "report") {
        const targetType = clean(body.targetType, 30);
        const targetId = clean(body.targetId, 240);
        const reason = clean(body.reason, 200);
        const allowed = ["post", "comment", "user", "place", "chat", "chat_message"];
        if (!allowed.includes(targetType) || !targetId) return { error: "檢舉對象無效。" };
        if (reason.length < 2) return { error: "請簡短描述檢舉原因。" };
        data.reports.unshift({
          id: randomUUID(), reporterId: user.id, reporterName: user.name || "",
          targetType, targetId, reason, status: "pending", ts: Date.now()
        });
        if (data.reports.length > 500) data.reports = data.reports.slice(0, 500);
        return { ok: true };
      }

      if (action === "supportMessage") {
        const text = clean(body.text, 1000);
        if (!text) return { error: "請輸入訊息。" };
        data.support = Array.isArray(data.support) ? data.support : [];
        let thread = data.support.find(t => t.userId === user.id);
        if (!thread) {
          thread = { id: randomUUID(), userId: user.id, name: user.name || "", email: user.email || "", messages: [], status: "open", ts: Date.now() };
          data.support.push(thread);
        }
        thread.messages = Array.isArray(thread.messages) ? thread.messages : [];
        thread.messages.push({ id: randomUUID(), from: "user", name: user.name || "", text, ts: Date.now() });
        thread.updatedAt = Date.now();
        thread.status = "open";
        return { ok: true };
      }

      if (action === "adminSupportReply") {
        if (!isAdmin(user.role)) return { error: "沒有權限。", status: 403 };
        const threadId = clean(body.threadId, 120);
        const text = clean(body.text, 1000);
        const t = (data.support || []).find(x => x.id === threadId);
        if (!t) return { error: "找不到客服對話。" };
        if (!text) return { error: "請輸入回覆。" };
        t.messages = Array.isArray(t.messages) ? t.messages : [];
        t.messages.push({ id: randomUUID(), from: "admin", name: user.name || "客服", text, ts: Date.now() });
        t.updatedAt = Date.now();
        t.status = "replied";
        return { ok: true };
      }

      if (action === "adminReportAction") {
        if (!isAdmin(user.role)) return { error: "沒有權限。", status: 403 };
        const reportId = clean(body.reportId, 120);
        const status = clean(body.status, 20);
        if (!["resolved", "rejected", "pending", "removed", "deleted"].includes(status)) return { error: "狀態無效。" };
        const r = (data.reports || []).find(x => x.id === reportId);
        if (!r) return { error: "找不到檢舉。" };
        if(status === "removed" || status === "deleted"){
          data.reports = (data.reports||[]).filter(x=>x.id !== reportId);
          pushAudit(data, user, "remove_report", "report", reportId, "移除檢舉");
          return { ok: true, removed:true };
        }
        r.status = status;
        r.handledBy = user.id;
        r.handledAt = Date.now();
        pushAudit(data, user, "report_"+status, "report", reportId, "檢舉狀態更新");
        return { ok: true };
      }

      if (action === "markNotifRead") {
        if(!user) return { status:401, error:"請先登入。" };
        const id = clean(body.id, 120);
        user.notifications = Array.isArray(user.notifications)?user.notifications:[];
        if(id==="all") user.notifications.forEach(n=>n.read=true);
        else { const n=user.notifications.find(x=>x.id===id); if(n) n.read=true; }
        return { ok:true };
      }
      if (action === "markNotifReadAll") {
        if(!user) return { status:401, error:"請先登入。" };
        (user.notifications||[]).forEach(n=>n.read=true);
        return { ok:true };
      }
      if (action === "blockUser" || action === "unblockUser") {
        if(!user) return { status:401, error:"請先登入。" };
        const otherId = clean(body.userId||body.otherId, 120);
        if(!otherId || otherId===user.id) return { error:"無效的使用者。" };
        user.blockedUsers = Array.isArray(user.blockedUsers)?user.blockedUsers:[];
        if(action==="blockUser"){ if(!user.blockedUsers.includes(otherId)) user.blockedUsers.push(otherId); user.friends=(user.friends||[]).filter(x=>x!==otherId); }
        else { user.blockedUsers = user.blockedUsers.filter(x=>x!==otherId); }
        return { ok:true };
      }
      if (action === "claimShopItem") {
        if(!user) return { status:401, error:"請先登入。" };
        const itemId = clean(body.itemId, 80);
        const item = shopCatalog().find(x=>x.id===itemId);
        if(!item) return { error:"找不到商品。" };
        if(item.freeUntil && Date.now()>item.freeUntil) return { error:"此免費領取已結束。" };
        user.inventory = Array.isArray(user.inventory)?user.inventory:[];
        if(user.inventory.includes(itemId)) return { error:"已領取過此商品。" };
        user.inventory.push(itemId);
        pushNotification(user,{type:"shop", title:"已領取商品", body:"你已領取「"+item.name+"」。"});
        return { ok:true };
      }
      if (action === "equipItem") {
        if(!user) return { status:401, error:"請先登入。" };
        const rawSlot = clean(body.slot || body.type, 30);
        const itemId = clean(body.itemId, 80);
        const slot = rawSlot === 'bio_effect' ? 'bioEffect' : rawSlot;
        if(!['frame','bioEffect'].includes(slot)) return { error:"無效欄位。" };
        user.inventory = Array.isArray(user.inventory)?user.inventory:[];
        if(itemId && !user.inventory.includes(itemId)) return { error:"你尚未擁有此商品。" };
        user[slot] = itemId;
        user.equipped = user.equipped && typeof user.equipped === 'object' ? user.equipped : {};
        if(slot === 'frame') user.equipped.frame = itemId;
        if(slot === 'bioEffect') user.equipped.bio_effect = itemId;
        return { ok:true };
      }
      if (action === "requestDeleteAccount") {
        if(!user) return { status:401, error:"請先登入。" };
        if(!body.confirm) return { error:"請確認刪除。" };
        user.status = "deletion_pending";
        user.deletionRequestedAt = Date.now();
        user.deletionReason = clean(body.reason,200);
        pushNotification(user,{type:"account", title:"已收到刪除帳號申請", body:"你的帳號已進入 30 天反悔期，期間可取消刪除。30 天後將刪除並依法保留必要紀錄最多 3 年。"});
        logAudit(data, user, "request_delete_account","user",user.id,user.name,"使用者申請刪除帳號",{});
        return { ok:true };
      }
      if (action === "cancelAccountDeletion") {
        if(!user) return { status:401, error:"請先登入。" };
        if(user.status !== "deletion_pending") return { error:"帳號目前不在刪除待確認狀態。" };
        user.status = "active";
        user.deletionRequestedAt = 0;
        user.deletionReason = "";
        pushNotification(user,{type:"account", title:"已取消刪除帳號", body:"你的帳號已恢復正常。"});
        logAudit(data, user, "cancel_delete_account","user",user.id,user.name,"取消刪除",{});
        return { ok:true };
      }
      if (action === "updatePrivacy") {
        if(!user) return { status:401, error:"請先登入。" };
        user.privacy = user.privacy && typeof user.privacy==="object" ? user.privacy : {showLocation:true,showBio:true,dmFrom:"everyone"};
        if(typeof body.showLocation === 'boolean') user.privacy.showLocation = body.showLocation;
        if(typeof body.showBio === 'boolean') user.privacy.showBio = body.showBio;
        if(['everyone','friends','nobody'].includes(body.dmFrom)) user.privacy.dmFrom = body.dmFrom;
        return { ok:true };
      }
      if (action === "adminBanUser" || action === "adminRemoveUser") {
        if (!isAdmin(user.role)) return { status: 403, error: "需要管理員權限。" };
        const targetId = clean(body.userId||body.id,120);
        const reason = clean(body.reason,200);
        const target = data.users.find(u=>u.id===targetId);
        if(!target) return { error:"找不到使用者。" };
        if(target.id===user.id) return { error:"不能對自己操作。" };
        if(target.role==="owner") return { error:"不能對擁有者操作。" };
        const rr = ROLE_RANK[user.role]||0; const tr = ROLE_RANK[target.role]||0;
        if(tr >= rr) return { error:"不能對同權限或更高權限者操作。" };
        if(!reason) return { error:"請填寫原因。" };
        if(action==="adminBanUser"){
          target.status = "banned"; target.banReason=reason; target.banBy=user.id; target.banAt=Date.now();
          pushNotification(target,{type:"ban", title:"帳號已被封禁", body:"你的帳號已被封禁。", reason});
          logAudit(data,user,"ban_user","user",target.id,target.name,reason,{});
        } else {
          target.status = "removed"; target.removedReason=reason; target.removedBy=user.id; target.removedAt=Date.now();
          pushNotification(target,{type:"remove", title:"帳號已被移除", body:"你的帳號已被移除。", reason});
          logAudit(data,user,"remove_user","user",target.id,target.name,reason,{});
        }
        return { ok:true };
      }
      if (action === "submitAppeal") {
        if(!user) return { status:401, error:"請先登入。" };
        const text = clean(body.text||body.reason,500);
        if(!text) return { error:"請填寫申訴內容。" };
        user.appeals = Array.isArray(user.appeals)?user.appeals:[];
        user.appeals.unshift({ id:uid(), ts:Date.now(), text, status:"pending", response:"" });
        logAudit(data,user,"submit_appeal","user",user.id,user.name,text.slice(0,120),{});
        return { ok:true };
      }
      if (action === "adminRespondAppeal") {
        if (!isAdmin(user.role)) return { status: 403, error: "需要管理員權限。" };
        const targetId = clean(body.userId,120); const appealId = clean(body.appealId,120);
        const approve = !!body.approve; const response = clean(body.response||body.reason,300);
        const target = data.users.find(u=>u.id===targetId); if(!target) return { error:"找不到使用者。" };
        const ap = (target.appeals||[]).find(a=>a.id===appealId); if(!ap) return { error:"找不到申訴。" };
        ap.status = approve ? "approved" : "rejected"; ap.response = response; ap.respondedAt=Date.now(); ap.by=user.id;
        if(approve){ target.status="active"; target.banReason=""; target.removedReason=""; }
        pushNotification(target,{type:"appeal", title: approve?"申訴已通過":"申訴未通過", body: approve?"你的申訴已通過，帳號已恢復。":"你的申訴未通過。", reason:response});
        logAudit(data,user, approve?"appeal_approve":"appeal_reject","user",target.id,target.name,response,{});
        return { ok:true };
      }
      if (action === "adminDeleteContent") {
        if (!isAdmin(user.role)) return { status: 403, error: "需要管理員權限。" };
        const kind = clean(body.kind,30); const id = clean(body.id,120); const reason = clean(body.reason,200);
        if(kind==="post"){ const p=data.posts.find(x=>x.id===id); if(!p) return {error:"找不到貼文"}; data.posts=data.posts.filter(x=>x.id!==id); const owner=data.users.find(u=>u.id===p.authorUserId); if(owner) pushNotification(owner,{type:"moderation",title:"貼文已被移除",body:"你的貼文已被管理員移除。",reason}); logAudit(data,user,"remove_post","post",id,p.title||"",reason,{}); return {ok:true}; }
        if(kind==="comment"){ const postId=clean(body.postId,120); const p=data.posts.find(x=>x.id===postId); if(!p) return {error:"找不到貼文"}; const c=(p.comments||[]).find(x=>x.id===id); p.comments=(p.comments||[]).filter(x=>x.id!==id); if(c){ const owner=data.users.find(u=>u.id===c.userId); if(owner) pushNotification(owner,{type:"moderation",title:"留言已被移除",body:"你的一則留言已被管理員移除。",reason}); } logAudit(data,user,"remove_comment","comment",id,"",reason,{}); return {ok:true}; }
        if(kind==="place"){ const pl=data.places.find(x=>x.id===id); if(!pl) return {error:"找不到景點"}; data.places=data.places.filter(x=>x.id!==id); const owner=data.users.find(u=>u.id===pl.authorUserId); if(owner) pushNotification(owner,{type:"moderation",title:"景點已被移除",body:"你提交的景點已被管理員移除。",reason}); logAudit(data,user,"remove_place","place",id,pl.name||"",reason,{}); return {ok:true}; }
        if(kind==="chat_message"){ const scope=clean(body.scope,20); const roomId=clean(body.roomId,120); let room=null; if(scope==='group') room=(data.chats.groups||[]).find(g=>g.id===roomId); else if(scope==='direct') room=(data.chats.direct||[]).find(d=>d.id===roomId); else room=(data.chats.official||{})[roomId]; if(!room) return {error:"找不到聊天室"}; const m=(room.messages||[]).find(x=>x.id===id); if(m){ m.unsent=true; m.text="（此訊息已被管理員移除）"; m.media=null; const owner=data.users.find(u=>u.id===m.userId); if(owner) pushNotification(owner,{type:"moderation",title:"訊息已被移除",body:"你的一則聊天室訊息已被管理員移除。",reason}); logAudit(data,user,"remove_chat_message","chat_message",id,"",reason,{scope,roomId}); } return {ok:true}; }
        return { error:"不支援的內容類型。" };
      }
      if (action === "adminListAudit") {
        if (!isAdmin(user.role)) return { status: 403, error: "需要管理員權限。" };
        const q = clean(body.q,80).toLowerCase();
        const list = (data.auditLog||[]).filter(x=>{
          if(!q) return true;
          return (x.action||'').toLowerCase().includes(q) || (x.actorName||'').toLowerCase().includes(q) || (x.targetName||'').toLowerCase().includes(q) || (x.reason||'').toLowerCase().includes(q);
        }).slice(0,200);
        return { ok:true, audit:list };
      }
      return { error: "不支援的操作。" };
    });

    if (result.error) return send(res, result.status || 400, { error: result.error });
    const data = result.data;
    const extra = result.extra || {};
    let user = null;
    if (extra.token) {
      const s = data.sessions.find(x => x.token === extra.token);
      user = s ? (data.users.find(u => u.id === s.userId) || null) : null;
    } else if (action !== "logout") {
      user = getSessionUser(data, req, body);
    }
    const payload = sanitizeForUser(data, user);
    payload.shopCatalog = shopCatalog();
    if (user && Array.isArray(user.notifications)) payload.notifications = user.notifications.slice(0, 50);
    return send(res, 200, { ok: true, ...extra, ...payload });
  } catch (e) {
    const msg = String((e && e.message) || e);
    const detail = String((e && e.stack) || msg);
    const hint = /supabase/i.test(msg) ? "請確認 Supabase app_store 資料表與 RLS 政策已建立" : undefined;
    return send(res, 502, { error: "伺服器錯誤：" + msg, detail, hint, action: String((req && req.url) || "") });
  }
};
