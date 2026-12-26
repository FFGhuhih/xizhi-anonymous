"use strict";
/* 汐止匿名版 App（Android APK 內嵌頁面）
   資料來自真實伺服器 API（/api/data，儲存於 board-data.json），
   本機只保存暱稱、設定與上次同步成功的內容快取，不使用任何範例或模擬資料。 */

const CATEGORIES = ["全部", "生活", "美食", "交通", "租房", "閒聊", "求助"];
const AREAS = ["汐止車站", "五堵", "樟樹灣", "社后", "中興路", "內湖東湖", "其他汐止"];
const PLACES = ["汐止車站", "拱北殿", "五堵", "樟樹灣", "基隆河邊", "社后", "中興路", "白雲寺", "汐止夜市"];
const ANIMALS = ["樹懶", "貓頭鷹", "水豚", "柴犬", "黑貓", "松鼠", "烏龜", "小鹿", "刺蝟", "企鵝"];
const COLORS = ["#0f766e", "#b45309", "#be185d", "#4338ca", "#15803d", "#0369a1", "#a21caf", "#c2410c"];
const LOCAL_VERSION = "1.2.0"; // 與 version.json 同步
const SITE_BASE = "https://xizhi-anonymous.vercel.app";
const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const API_BASE = NATIVE ? SITE_BASE : "";

const ROOMS = [
  { id: "night", name: "夜貓閒聊室", desc: "深夜睡不著，來汐止交換廢話" },
  { id: "food", name: "吃貨交換所", desc: "汐止哪家便當、小吃值得吃？" },
  { id: "rent", name: "租房互助", desc: "找房、找室友、搬家經驗談" },
  { id: "commute", name: "通勤救援", desc: "火車誤點、塞車即時回報" },
];
const ICON_HEART = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>';
const ICON_CHAT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-3-.4-4.2-1L3 20l1.1-5.1A8.5 8.5 0 1 1 21 11.5z"/></svg>';
const ICON_CHAT_SM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-3-.4-4.2-1L3 20l1.1-5.1A8.5 8.5 0 1 1 21 11.5z"/></svg>';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
function randomName() { return pick(PLACES) + "的" + pick(ANIMALS); }
function pad2(n) { return String(n).padStart(2, "0"); }

const store = {
  get(key, fallback) { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; } },
  set(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} },
  remove(key) { try { localStorage.removeItem(key); } catch {} },
};

/* 設定（只存本機） */
const DEFAULT_SETTINGS = { theme: "system", fontSize: "standard", animations: true, autoSync: true, autoCheck: true, timeFormat: "relative", defaultSort: "new" };
let settings = { ...DEFAULT_SETTINGS, ...(store.get("xizhi_settings_v1", {}) || {}) };
function saveSettings() { store.set("xizhi_settings_v1", settings); }
function applySettings() {
  const root = document.documentElement;
  const dark = settings.theme === "dark" || (settings.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  root.dataset.theme = dark ? "dark" : "light";
  root.dataset.font = settings.fontSize || "standard";
  root.dataset.animations = settings.animations === false ? "off" : "on";
}

/* 裝置身分（區分自己的貼文/留言/按讚，不需帳號） */
let deviceId = store.get("xizhi_device_v1", null);
if (!deviceId) {
  deviceId = (crypto.randomUUID ? crypto.randomUUID() : "d" + Date.now() + "-" + Math.random().toString(36).slice(2, 12));
  store.set("xizhi_device_v1", deviceId);
}
let myName = store.get("xizhi_myname_v1", null);
let myColor = store.get("xizhi_mycolor_v1", null);
if (!myName) { myName = randomName(); myColor = pick(COLORS); persistIdentity(); }
function persistIdentity() { store.set("xizhi_myname_v1", myName); store.set("xizhi_mycolor_v1", myColor); }

/* 伺服器資料狀態 */
let posts = [];
let chats = { night: [], food: [], rent: [], commute: [] };
let state = { category: "全部", sort: settings.defaultSort === "hot" ? "hot" : "new", query: "", view: "boardView", room: null, openComments: new Set(), lastSyncAt: null, serverOk: null, hadCache: false };
const cached = store.get("xizhi_server_cache_v1", null);
if (cached && cached.data && Array.isArray(cached.data.posts)) {
  posts = cached.data.posts;
  chats = cached.data.chats || chats;
  state.lastSyncAt = cached.at || null;
  state.hadCache = true;
}
function saveCache() { store.set("xizhi_server_cache_v1", { at: state.lastSyncAt, data: { posts, chats } }); }

function formatTime(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  if (settings.timeFormat === "absolute") return `${d.getMonth() + 1}/${d.getDate()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  const diff = Date.now() - ts;
  if (diff < 60e3) return "剛剛";
  if (diff < 3600e3) return Math.floor(diff / 60e3) + " 分鐘前";
  if (diff < 86400e3) return Math.floor(diff / 3600e3) + " 小時前";
  return Math.floor(diff / 86400e3) + " 天前";
}
function syncTimeText() {
  if (!state.lastSyncAt) return settings.autoSync ? "尚未同步" : "尚未同步（已關閉自動同步）";
  const d = new Date(state.lastSyncAt);
  return `上次同步 ${d.getMonth() + 1}/${d.getDate()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
function avatar(name, color, cls) { return `<div class="avatar ${cls || ""}" style="background:${esc(color)}" aria-hidden="true">${esc((name || "匿").slice(-1))}</div>`; }
function setStatus(text, isError) {
  const el = $("#settingsStatus"); if (!el) return;
  el.textContent = text || "";
  el.classList.toggle("error", !!isError);
}
function updateSyncLabels() {
  const note = $("#syncNote"); if (note) note.textContent = state.serverOk === false && !state.hadCache ? "連不上伺服器" : syncTimeText();
  const about = $("#aboutSync");
  if (about) about.textContent = state.serverOk === false ? "連線異常，顯示上次同步內容" : state.lastSyncAt ? `已同步（${syncTimeText()}）` : "尚未同步";
}
function showNotice(text, btnLabel, onClick) {
  const bar = $("#updateBar"); if (!bar) return;
  $("#updateText").textContent = text;
  const btn = $("#updateBtn");
  btn.textContent = btnLabel || "知道了";
  btn.onclick = onClick || (() => bar.classList.add("hidden"));
  bar.classList.remove("hidden");
}
function hideNotice() { const b = $("#updateBar"); if (b) b.classList.add("hidden"); }

/* ---------- 伺服器同步 ---------- */
async function apiError(resp) {
  let msg = "伺服器忙碌中，請稍後再試。";
  try { const j = await resp.json(); if (j && j.error) msg = j.error; } catch {}
  return new Error(msg);
}
async function fetchData(manual) {
  const btns = [$("#boardSyncBtn"), $("#syncNowBtn")].filter(Boolean);
  btns.forEach((b) => (b.disabled = true));
  if (manual) setStatus("正在同步最新內容…");
  try {
    const r = await fetch(`${API_BASE}/api/data?device=${encodeURIComponent(deviceId)}&t=${Date.now()}`, { cache: "no-store" });
    if (!r.ok) throw await apiError(r);
    const data = await r.json();
    posts = Array.isArray(data.posts) ? data.posts : [];
    chats = data.chats || chats;
    state.lastSyncAt = Date.now();
    state.serverOk = true;
    saveCache();
    renderChips(); renderPosts(); renderRooms(); renderMine(); renderMessages();
    if (manual) setStatus(`同步完成：${syncTimeText()}`);
    return true;
  } catch (e) {
    state.serverOk = false;
    renderPosts(); renderRooms(); renderMessages();
    if (manual) setStatus(e.message || "同步失敗，請稍後再試。", true);
    return false;
  } finally {
    btns.forEach((b) => (b.disabled = false));
    updateSyncLabels();
  }
}
async function mutate(payload, btn) {
  if (btn) btn.disabled = true;
  try {
    const r = await fetch(`${API_BASE}/api/data`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId, nickname: myName, color: myColor, ...payload }),
    });
    if (!r.ok) throw await apiError(r);
    const data = await r.json();
    posts = Array.isArray(data.posts) ? data.posts : posts;
    chats = data.chats || chats;
    state.lastSyncAt = Date.now();
    state.serverOk = true;
    saveCache();
    renderChips(); renderPosts(); renderRooms(); renderMine(); renderMessages(); updateSyncLabels();
    return true;
  } catch (e) {
    showNotice(e.message || "操作失敗，請稍後再試。");
    return false;
  } finally {
    if (btn) btn.disabled = false;
  }
}

/* ---------- 檢查更新 ---------- */
async function checkForUpdates(manual) {
  if (manual) setStatus("正在檢查更新…");
  try {
    const r = await fetch(`${API_BASE}/version.json?t=${Date.now()}`, { cache: "no-store" });
    if (!r.ok) throw new Error("bad");
    const v = await r.json();
    if (!v.version || v.version === LOCAL_VERSION) {
      if (manual) setStatus(`已經是最新版本 ${LOCAL_VERSION}`);
      return true;
    }
    showNotice(`發現新版本 ${v.version}${v.notes ? "：" + v.notes : ""}`, NATIVE ? "前往下載" : "立即更新", async () => {
      if (NATIVE) { location.href = SITE_BASE + "/download.html"; return; }
      try {
        const keys = await caches.keys(); await Promise.all(keys.map((k) => caches.delete(k)));
        const regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.map((x) => x.unregister()));
      } catch {}
      location.reload();
    });
    if (manual) setStatus(`發現新版本 ${v.version}，請依上方提示更新。`);
    return false;
  } catch (e) {
    if (manual) setStatus("檢查失敗，請確認網路後再試。", true);
    return false;
  }
}

/* ---------- 版面 ---------- */
function renderChips() {
  $("#categoryChips").innerHTML = CATEGORIES.map((c) =>
    `<button type="button" class="chip ${state.category === c ? "active" : ""}" data-cat="${esc(c)}">${esc(c)}</button>`).join("");
  document.querySelectorAll("[data-cat]").forEach((b) => b.addEventListener("click", () => { state.category = b.dataset.cat; renderChips(); renderPosts(); }));
}
function visiblePosts() {
  const q = state.query.trim().toLowerCase();
  let list = posts.filter((p) =>
    (state.category === "全部" || p.category === state.category) &&
    (!q || (p.title + p.body + p.area + p.nickname).toLowerCase().includes(q)));
  return [...list].sort((a, b) => state.sort === "hot" ? (b.likes - a.likes) : (b.ts - a.ts));
}
function renderPosts() {
  const list = visiblePosts();
  const emptyEl = $("#emptyBoard");
  if (list.length === 0) {
    emptyEl.textContent = posts.length === 0
      ? (state.serverOk === false ? "連不上資料伺服器，內容無法載入。請檢查網路後點「同步最新內容」。" : state.serverOk === null && !state.hadCache ? "正在載入最新內容…" : "還沒有任何貼文，成為第一個分享汐止生活的人。")
      : "沒有符合的貼文，換個關鍵字或分類試試。";
    emptyEl.classList.remove("hidden");
  } else emptyEl.classList.add("hidden");

  $("#postList").innerHTML = list.map((p) => `
    <article class="post" data-id="${p.id}">
      <div class="post-head">
        ${avatar(p.nickname, p.color)}
        <div class="post-meta">
          <div class="post-name">${esc(p.nickname)}<span class="tag">${esc(p.category)}</span>${p.likes >= 50 ? '<span class="tag hot">熱門</span>' : ""}</div>
          <div class="post-sub">${esc(p.area)} · ${formatTime(p.ts)}${p.mine ? " · 我的文" : ""}</div>
        </div>
        ${p.mine ? `<button type="button" class="del-btn" data-del-post="${p.id}">刪除</button>` : ""}
      </div>
      <h3>${esc(p.title)}</h3>
      <p class="post-body">${esc(p.body)}</p>
      <div class="post-actions">
        <button type="button" class="action-btn like-btn ${p.liked ? "liked" : ""}" data-id="${p.id}" aria-label="按讚">${ICON_HEART}<span>${p.likes}</span></button>
        <button type="button" class="action-btn comment-toggle" data-id="${p.id}">${ICON_CHAT}<span>${p.comments.length} 留言</span></button>
      </div>
      <div class="comments ${state.openComments.has(p.id) ? "" : "hidden"}">
        ${p.comments.map((c) => `<div class="comment">${avatar(c.nickname, c.color)}<div class="comment-main"><b>${esc(c.nickname)}</b><p>${esc(c.text)}</p></div>${c.mine ? `<button type="button" class="del-btn" data-del-comment="${p.id}:${c.id}" aria-label="刪除留言">刪除</button>` : ""}</div>`).join("")}
        <form class="comment-form" data-id="${p.id}">
          <input type="text" maxlength="300" placeholder="匿名留言…" aria-label="匿名留言" required>
          <button type="submit">留言</button>
        </form>
      </div>
    </article>`).join("");

  document.querySelectorAll(".like-btn").forEach((b) => b.addEventListener("click", async () => {
    const p = posts.find((x) => x.id === b.dataset.id); if (!p) return;
    await mutate({ action: "toggleLike", postId: p.id, liked: !p.liked }, b);
  }));
  document.querySelectorAll(".comment-toggle").forEach((b) => b.addEventListener("click", () => {
    state.openComments.has(b.dataset.id) ? state.openComments.delete(b.dataset.id) : state.openComments.add(b.dataset.id);
    renderPosts();
  }));
  document.querySelectorAll("[data-del-post]").forEach((b) => b.addEventListener("click", async () => {
    if (!confirm("刪除這篇貼文？刪除後無法復原。")) return;
    await mutate({ action: "deletePost", postId: b.dataset.delPost }, b);
  }));
  document.querySelectorAll("[data-del-comment]").forEach((b) => b.addEventListener("click", async () => {
    const [postId, commentId] = b.dataset.delComment.split(":");
    if (!confirm("刪除這則留言？刪除後無法復原。")) return;
    await mutate({ action: "deleteComment", postId, commentId }, b);
  }));
  document.querySelectorAll(".comment-form").forEach((f) => f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const p = posts.find((x) => x.id === f.dataset.id); if (!p) return;
    const input = f.querySelector("input"), btn = f.querySelector("button");
    const text = input.value.trim(); if (!text) return;
    state.openComments.add(p.id);
    if (await mutate({ action: "addComment", postId: p.id, text }, btn)) input.value = "";
  }));
}

/* ---------- 聊天 ---------- */
function roomIcon(id) {
  const paths = {
    night: '<path d="M20 13.2A8.2 8.2 0 1 1 10.8 4a6.6 6.6 0 0 0 9.2 9.2z"/>',
    food: '<path d="M4 11h16a8 8 0 0 1-8 8H4z"/><path d="M8 7c0-1.5 1-1.5 1-3M12 7c0-1.5 1-1.5 1-3M16 7c0-1.5 1-1.5 1-3"/>',
    rent: '<path d="M3.5 11 12 3.5 20.5 11"/><path d="M5.5 9.5V20h13V9.5"/>',
    commute: '<rect x="5" y="3.5" width="14" height="14" rx="3"/><path d="M5 11h14M8 21l1.5-3.5M16 21l-1.5-3.5"/><circle cx="9" cy="14.5" r=".6" fill="currentColor"/><circle cx="15" cy="14.5" r=".6" fill="currentColor"/>',
  };
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[id] || paths.night}</svg>`;
}
function renderRooms() {
  $("#roomList").innerHTML = ROOMS.map((r) => {
    const msgs = chats[r.id] || [];
    const last = msgs[msgs.length - 1];
    return `<button type="button" class="room" data-room="${r.id}">
      <span class="room-icon" aria-hidden="true">${roomIcon(r.id)}</span>
      <span><span class="room-name">${esc(r.name)}</span><span class="room-last" style="display:block">${last ? esc(last.nickname) + "：" + esc(last.text) : esc(r.desc)}</span></span>
      <span class="room-count">${msgs.length} 則</span></button>`;
  }).join("");
  document.querySelectorAll("[data-room]").forEach((b) => b.addEventListener("click", () => openRoom(b.dataset.room)));
}
function openRoom(id) {
  state.room = id;
  const room = ROOMS.find((r) => r.id === id);
  $("#chatRoomTitle").textContent = room.name;
  $("#chatRoomSub").textContent = room.desc;
  showView("chatRoomView");
  renderMessages();
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === "chatListView"));
}
function renderMessages() {
  if (!state.room) return;
  const msgs = chats[state.room] || [];
  $("#messageList").innerHTML = msgs.length
    ? msgs.map((m) => `<div class="msg ${m.mine ? "mine" : ""}"><div class="who">${esc(m.nickname)} · ${formatTime(m.ts)}</div><p>${esc(m.text)}</p></div>`).join("")
    : `<div class="chat-empty">這個聊天室還沒有訊息，說第一句話吧。</div>`;
  const el = $("#messageList"); el.scrollTop = el.scrollHeight;
}

/* ---------- 我的 / 設定 ---------- */
function renderMine() {
  $("#myName").textContent = myName;
  const box = $("#myAvatar"); box.textContent = myName.slice(-1); box.style.background = myColor;
  $("#composerName").textContent = myName;
  const cn = $("#customName"); if (cn && document.activeElement !== cn) cn.value = myName;
  $("#statPosts").textContent = posts.filter((p) => p.mine).length;
  $("#statLikes").textContent = posts.filter((p) => p.liked).length;
  $("#statComments").textContent = posts.reduce((n, p) => n + p.comments.filter((c) => c.mine).length, 0);
}
function detectPlatform() {
  if (NATIVE) {
    try { const p = window.Capacitor.getPlatform(); return p === "android" ? "Android App" : p === "ios" ? "iOS App" : "App"; } catch { return "App"; }
  }
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return "Android 瀏覽器";
  if (/iPhone|iPad|iPod/i.test(ua)) return "iOS 瀏覽器";
  return "電腦瀏覽器";
}
function populateSettingsUI() {
  const set = (id, v) => { const el = $(id); if (el) el.value = v; };
  set("#themeSelect", settings.theme);
  set("#fontSelect", settings.fontSize);
  set("#timeSelect", settings.timeFormat);
  set("#sortSelect", settings.defaultSort);
  const t = (id, v) => { const el = $(id); if (el) el.checked = !!v; };
  t("#animToggle", settings.animations !== false);
  t("#autoSyncToggle", settings.autoSync !== false);
  t("#autoCheckToggle", settings.autoCheck !== false);
  const cn = $("#customName"); if (cn) cn.value = myName;
  const av = $("#aboutVersion"); if (av) av.textContent = LOCAL_VERSION;
  const ap = $("#aboutPlatform"); if (ap) ap.textContent = detectPlatform();
}
function setSort(v) {
  state.sort = v === "hot" ? "hot" : "new";
  $("#sortNew").classList.toggle("active", state.sort === "new");
  $("#sortHot").classList.toggle("active", state.sort === "hot");
  renderPosts();
}

/* ---------- 畫面切換 / 發文 ---------- */
function showView(id) {
  state.view = id;
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === id));
  if (id !== "chatRoomView") document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === id));
  $("#fabPost").classList.toggle("hidden", id === "chatRoomView");
  window.scrollTo({ top: 0 });
}
function fillSelects() {
  $("#postCategory").innerHTML = CATEGORIES.slice(1).map((c) => `<option>${esc(c)}</option>`).join("");
  $("#postArea").innerHTML = AREAS.map((c) => `<option>${esc(c)}</option>`).join("");
}

function init() {
  applySettings();
  fillSelects();
  setSort(settings.defaultSort);
  renderChips(); renderPosts(); renderRooms(); renderMine(); populateSettingsUI(); updateSyncLabels();

  document.querySelectorAll(".nav-btn").forEach((b) => b.addEventListener("click", () => showView(b.dataset.view)));
  $("#searchInput").addEventListener("input", (e) => { state.query = e.target.value; renderPosts(); });
  $("#sortNew").addEventListener("click", () => setSort("new"));
  $("#sortHot").addEventListener("click", () => setSort("hot"));
  $("#boardSyncBtn").addEventListener("click", () => fetchData(true));

  const openComposer = () => { $("#composer").classList.remove("hidden"); setTimeout(() => $("#postTitle").focus(), 60); };
  const closeComposer = () => $("#composer").classList.add("hidden");
  $("#fabPost").addEventListener("click", openComposer);
  $("#newPostTop").addEventListener("click", openComposer);
  $("#closeComposer").addEventListener("click", closeComposer);
  $("#composer").addEventListener("click", (e) => { if (e.target === e.currentTarget) closeComposer(); });
  $("#postForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector(".primary-btn");
    const ok = await mutate({
      action: "createPost", category: $("#postCategory").value, area: $("#postArea").value,
      title: $("#postTitle").value.trim(), body: $("#postBody").value.trim(),
    }, btn);
    if (!ok) return;
    closeComposer(); e.target.reset();
    state.category = "全部"; state.query = ""; $("#searchInput").value = "";
    renderChips(); renderPosts(); showView("boardView");
    window.scrollTo({ top: 0 });
  });

  $("#backRooms").addEventListener("click", () => { renderRooms(); showView("chatListView"); });
  $("#chatForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = $("#chatInput"), btn = e.target.querySelector(".send-btn");
    const text = input.value.trim();
    if (!text || !state.room) return;
    if (await mutate({ action: "addChat", roomId: state.room, text }, btn)) input.value = "";
  });

  /* 設定綁定 */
  const bindSetting = (id, fn) => { const el = $(id); if (el) el.addEventListener("change", fn); };
  bindSetting("#themeSelect", (e) => { settings.theme = e.target.value; saveSettings(); applySettings(); setStatus("外觀模式已更新"); });
  bindSetting("#fontSelect", (e) => { settings.fontSize = e.target.value; saveSettings(); applySettings(); setStatus("字體大小已更新"); });
  bindSetting("#timeSelect", (e) => { settings.timeFormat = e.target.value; saveSettings(); renderPosts(); renderMessages(); setStatus("時間顯示已更新"); });
  bindSetting("#sortSelect", (e) => { settings.defaultSort = e.target.value; saveSettings(); setSort(e.target.value); setStatus("預設排序已更新"); });
  bindSetting("#animToggle", (e) => { settings.animations = e.target.checked; saveSettings(); applySettings(); setStatus(e.target.checked ? "動畫效果已開啟" : "動畫效果已關閉"); });
  bindSetting("#autoSyncToggle", (e) => { settings.autoSync = e.target.checked; saveSettings(); updateSyncLabels(); setStatus(e.target.checked ? "開啟時會自動同步資料" : "已關閉自動同步，可隨時手動同步"); });
  bindSetting("#autoCheckToggle", (e) => { settings.autoCheck = e.target.checked; saveSettings(); setStatus(e.target.checked ? "開啟時會自動檢查更新" : "已關閉自動檢查更新，可隨時手動檢查"); });
  if (matchMedia("(prefers-color-scheme: dark)").addEventListener) {
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (settings.theme === "system") applySettings(); });
  }

  const regen = () => { myName = randomName(); myColor = pick(COLORS); persistIdentity(); renderMine(); };
  const regenBtn = $("#regenName"); if (regenBtn) regenBtn.addEventListener("click", () => { regen(); setStatus("暱稱已換新，之後發文會用新名字"); });
  $("#saveNameBtn").addEventListener("click", () => {
    const v = $("#customName").value.trim();
    if (!v) { setStatus("暱稱不能空白", true); return; }
    myName = v.slice(0, 16); persistIdentity(); renderMine(); setStatus("暱稱已儲存");
  });
  $("#customName").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); $("#saveNameBtn").click(); } });

  $("#syncNowBtn").addEventListener("click", () => fetchData(true));
  $("#checkUpdateBtn").addEventListener("click", () => checkForUpdates(true));
  $("#clearLocalBtn").addEventListener("click", () => {
    if (!confirm("清除這台裝置的暱稱與所有設定？伺服器上的貼文不會刪除。")) return;
    store.remove("xizhi_myname_v1"); store.remove("xizhi_mycolor_v1"); store.remove("xizhi_settings_v1");
    settings = { ...DEFAULT_SETTINGS };
    myName = randomName(); myColor = pick(COLORS); persistIdentity();
    saveSettings(); applySettings(); populateSettingsUI(); setSort(settings.defaultSort); renderMine(); updateSyncLabels();
    setStatus("本機暱稱與設定已清除，已產生新暱稱");
  });

  // 開啟時行為：先顯示快取，再依設定同步與檢查更新
  if (!state.hadCache || settings.autoSync !== false) fetchData(false);
  if (settings.autoCheck !== false) checkForUpdates(false);
  if ("serviceWorker" in navigator && !NATIVE) navigator.serviceWorker.register("sw.js").catch(() => {});
}
document.addEventListener("DOMContentLoaded", init);
