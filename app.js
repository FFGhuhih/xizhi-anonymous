"use strict";
/* 汐止匿名版 — 純前端示範版，資料存 localStorage（每台裝置各自獨立，尚無後端伺服器） */

const CATEGORIES = ["全部", "生活", "美食", "交通", "租房", "閒聊", "求助"];
const AREAS = ["汐止車站", "五堵", "樟樹灣", "社后", "中興路", "內湖東湖", "其他汐止"];
const PLACES = ["汐止車站", "拱北殿", "五堵", "樟樹灣", "基隆河邊", "社后", "中興路", "白雲寺", "汐止夜市"];
const ANIMALS = ["樹懶", "貓頭鷹", "水豚", "柴犬", "黑貓", "松鼠", "烏龜", "小鹿", "刺蝟", "企鵝"];
const COLORS = ["#0f766e", "#b45309", "#be185d", "#4338ca", "#15803d", "#0369a1", "#a21caf", "#c2410c"];
const LOCAL_VERSION = "1.1.1"; // 與 version.json 同步；遠端版本不同時提示更新

const ROOMS = [
  { id: "night", icon: "🌙", name: "夜貓閒聊室", desc: "深夜睡不著，來汐止交換廢話" },
  { id: "food", icon: "🍜", name: "吃貨交換所", desc: "汐止哪家便當、小吃值得吃？" },
  { id: "rent", icon: "🏠", name: "租房互助", desc: "找房、找室友、搬家經驗談" },
  { id: "commute", icon: "🚇", name: "通勤救援", desc: "火車誤點、塞車即時回報" },
];
const REPLIES = [
  "推一個！我也住這附近，完全同意。",
  "汐止人路過，這真的有感。",
  "可以私下約在汐止車站面交喔。",
  "先收藏這篇，謝謝匿名大大。",
  "這話題我也想問很久了…",
  "哈哈汐止名產就是雨，懂的都懂。",
];

const now = Date.now();
const H = 3600e3;
function seedPosts() {
  return [
    { id: "s1", mine: false, name: "樟樹灣的樹懶", color: COLORS[0], category: "交通", area: "汐止車站", title: "汐止車站晚上的雨棚真的太擠了", body: "下雨天大家都擠在出口，機車道也跟著塞。想問有沒有人知道哪個門人比較少？我都從後站繞，但下雨還是濕透半身。", likes: 42, liked: false, comments: [{ name: "基隆河邊的貓頭鷹", color: COLORS[2], text: "後站那邊真的比較空，推一個。", mine: false }] , ts: now - 2 * H },
    { id: "s2", mine: false, name: "五堵的水豚", color: COLORS[3], category: "美食", area: "五堵", title: "五堵哪家便當最划算？求推薦", body: "最近中午不知道吃什麼，預算 100 元上下。吃過幾家都覺得份量少，想找 CP 值高的，老闆便當或雞腿便當都可以。", likes: 31, liked: false, comments: [], ts: now - 5 * H },
    { id: "s3", mine: false, name: "社后的柴犬", color: COLORS[1], category: "租房", area: "社后", title: "【求租】社后附近兩房，預算兩萬內", body: "兩人上班族，想找兩房一廳，有廚房更好。離汐止車站騎車 10 分鐘內都可以，謝謝大家推薦物件或房東聯絡方式。", likes: 18, liked: false, comments: [{ name: "中興路的松鼠", color: COLORS[4], text: "社后新成屋那區可以看看，記得問清楚管理費。", mine: false }], ts: now - 9 * H },
    { id: "s4", mine: false, name: "拱北殿的黑貓", color: COLORS[6], category: "生活", area: "汐止車站", title: "汐止河濱公園傍晚跑步路線分享", body: "從汐止車站一路沿基隆河往南港方向，傍晚風景真的很美。提醒大家河邊蚊子多，記得帶防蚊液，路面有些地方燈比較暗。", likes: 27, liked: false, comments: [], ts: now - 14 * H },
    { id: "s5", mine: false, name: "中興路的刺蝟", color: COLORS[5], category: "求助", area: "中興路", title: "有人在中興路撿到橘貓項圈嗎？", body: "家貓昨天溜出門，橘貓、很親人，項圈是藍色鈴鐺款。最後出現地點大概在中興路派出所附近，有看到的話拜託留言，感激不盡。", likes: 56, liked: false, comments: [{ name: "白雲寺的小鹿", color: COLORS[7], text: "下午在全聯門口有看到類似的貓，往巷子跑了，可以去問問店員。", mine: false }, { name: "夜市的企鵝", color: COLORS[2], text: "幫推！希望貓咪平安回家。", mine: false }], ts: now - 20 * H },
    { id: "s6", mine: false, name: "基隆河邊的烏龜", color: COLORS[4], category: "閒聊", area: "其他汐止", title: "汐止的雨到底有沒有在客家？", body: "台北沒下雨，汐止已經下兩小時。想問這是汐止的常態還是這週特別狂？每次朋友來都說汐止在下雨，超有感。", likes: 89, liked: false, comments: [{ name: "五堵的松鼠", color: COLORS[1], text: "汐止雨量驚人是真的，傘要隨身帶。", mine: false }], ts: now - 30 * H },
    { id: "s7", mine: false, name: "內湖的貓頭鷹", color: COLORS[0], category: "美食", area: "內湖東湖", title: "東湖市場附近的隱藏小吃", body: "假日去東湖市場買菜，發現巷子裡有一間沒招牌的小店，滷肉飯加半熟蛋才 60 元。有人知道店名或營業時間嗎？只開早上。", likes: 23, liked: false, comments: [], ts: now - 48 * H },
  ];
}
function seedChats() {
  return {
    night: [
      { name: "樟樹灣的樹懶", color: COLORS[0], text: "汐止又下雨了，誰也還沒睡？", mine: false },
      { name: "五堵的水豚", color: COLORS[3], text: "我還在趕報告，陪聊 +1", mine: false },
    ],
    food: [
      { name: "社后的柴犬", color: COLORS[1], text: "今天午餐吃什麼？汐止車站附近有推薦嗎", mine: false },
      { name: "中興路的松鼠", color: COLORS[4], text: "雞腿便當那家排隊很長，但值得", mine: false },
    ],
    rent: [
      { name: "拱北殿的黑貓", color: COLORS[6], text: "請問汐止租兩房大概行情多少？", mine: false },
    ],
    commute: [
      { name: "基隆河邊的烏龜", color: COLORS[4], text: "剛剛火車誤點約 8 分鐘，台北方向注意", mine: false },
    ],
  };
}

/* ---------- 雲端檢查（每次開啟執行） ----------
   config.json 的 remoteDataUrl 可指向 data.json（同站/GitHub/Vercel）
   或雲端硬碟直連，例如 Google Drive: https://drive.google.com/uc?export=download&id=檔案ID
   遠端 updatedAt 比上次同步新時才套用，並保留本機自己發的文/留言/按讚。 */
async function loadRemoteJson(url) {
  try {
    const r = await fetch(url + (url.includes("?") ? "&" : "?") + "t=" + Date.now(), { cache: "no-store" });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
function showUpdateBar(text, btnLabel, onClick) {
  const bar = $("#updateBar"); if (!bar) return;
  $("#updateText").textContent = text;
  const btn = $("#updateBtn"); btn.textContent = btnLabel;
  btn.onclick = onClick;
  bar.classList.remove("hidden");
}
async function syncRemoteOnOpen() {
  const cfg = (await loadRemoteJson("config.json")) || {};
  const data = await loadRemoteJson(cfg.remoteDataUrl || "data.json");
  if (data && Array.isArray(data.posts)) {
    const remoteAt = data.updatedAt || "";
    const savedAt = store.get("xizhi_cloud_updated_v1", "");
    const hadLocal = !!store.get("xizhi_posts_v1", null);
    if (!(hadLocal && remoteAt && savedAt && remoteAt <= savedAt) && !(hadLocal && !remoteAt)) {
      const minePosts = posts.filter((p) => p.mine);
      const likedIds = new Set(posts.filter((p) => p.liked).map((p) => p.id));
      const myComments = {};
      posts.forEach((p) => { const mc = p.comments.filter((c) => c.mine); if (mc.length) myComments[p.id] = mc; });
      const base = data.posts.map((p) => ({
        ...p, ts: Date.now() - (p.hoursAgo || 0) * H,
        liked: likedIds.has(p.id), likes: (p.likes || 0) + (likedIds.has(p.id) ? 1 : 0),
        comments: [...(p.comments || []), ...(myComments[p.id] || [])],
      }));
      posts = [...minePosts, ...base.filter((p) => !minePosts.some((m) => m.id === p.id))];
      if (data.chats) {
        const merged = {};
        for (const id of Object.keys(data.chats)) merged[id] = [...data.chats[id], ...(chats[id] || []).filter((m) => m.mine)];
        for (const id of Object.keys(chats)) if (!(id in merged)) merged[id] = chats[id];
        chats = merged;
      }
      if (remoteAt) store.set("xizhi_cloud_updated_v1", remoteAt);
      persist();
      if (hadLocal) showUpdateBar("雲端資料有更新，已同步最新內容（你的貼文與留言已保留）。", "知道了", () => $("#updateBar").classList.add("hidden"));
    }
  }
  // App 本體版本檢查：雲端 version.json 與本機不同時，提示清快取重載
  const ver = await loadRemoteJson(cfg.versionUrl || "version.json");
  if (ver && ver.version && ver.version !== LOCAL_VERSION && store.get("xizhi_seen_version_v1", "") !== ver.version) {
    showUpdateBar(`有新版本 ${ver.version}，按「立即更新」重新載入。`, "立即更新", async () => {
      store.set("xizhi_seen_version_v1", ver.version);
      try {
        const keys = await caches.keys(); await Promise.all(keys.map((k) => caches.delete(k)));
        const regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.map((r) => r.unregister()));
      } catch {}
      location.reload();
    });
  }
}

const store = {
  get(key, fallback) { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; } },
  set(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} },
};

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]; // 必須在下方 randomName() 首次呼叫前初始化
let posts = store.get("xizhi_posts_v1", null) || seedPosts();
let chats = store.get("xizhi_chats_v1", null) || seedChats();
let myName = store.get("xizhi_myname_v1", null);
let myColor = store.get("xizhi_mycolor_v1", null);
if (!myName) { myName = randomName(); myColor = pick(COLORS); persistIdentity(); }

let state = { category: "全部", sort: "new", query: "", view: "boardView", room: null, openComments: new Set() };

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function randomName() { return pick(PLACES) + "的" + pick(ANIMALS); }
function persistIdentity() { store.set("xizhi_myname_v1", myName); store.set("xizhi_mycolor_v1", myColor); }
function persist() { store.set("xizhi_posts_v1", posts); store.set("xizhi_chats_v1", chats); }
function timeAgo(ts) {
  const d = Date.now() - ts;
  if (d < 60e3) return "剛剛";
  if (d < H) return Math.floor(d / 60e3) + " 分鐘前";
  if (d < 24 * H) return Math.floor(d / H) + " 小時前";
  return Math.floor(d / 24 * H) + " 天前";
}
function avatar(name, color, cls) { return `<div class="avatar ${cls || ""}" style="background:${color}" aria-hidden="true">${esc(name.slice(-1))}</div>`; }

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
    (!q || (p.title + p.body + p.area + p.name).toLowerCase().includes(q)));
  list = [...list].sort((a, b) => state.sort === "hot" ? (b.likes - a.likes) : (b.ts - a.ts));
  return list;
}
function renderPosts() {
  const list = visiblePosts();
  $("#emptyBoard").classList.toggle("hidden", list.length > 0);
  $("#postList").innerHTML = list.map((p) => `
    <article class="post" data-id="${p.id}">
      <div class="post-head">
        ${avatar(p.name, p.color)}
        <div class="post-meta">
          <div class="post-name">${esc(p.name)}<span class="tag">${esc(p.category)}</span>${p.likes >= 50 ? '<span class="tag hot">🔥 熱門</span>' : ""}</div>
          <div class="post-sub">${esc(p.area)} · ${timeAgo(p.ts)}${p.mine ? " · 我的文" : ""}</div>
        </div>
      </div>
      <h3>${esc(p.title)}</h3>
      <p class="post-body">${esc(p.body)}</p>
      <div class="post-actions">
        <button type="button" class="action-btn like-btn ${p.liked ? "liked" : ""}" data-id="${p.id}">${p.liked ? "❤️" : "🤍"} ${p.likes}</button>
        <button type="button" class="action-btn comment-toggle" data-id="${p.id}">💬 ${p.comments.length} 留言</button>
      </div>
      <div class="comments ${state.openComments.has(p.id) ? "" : "hidden"}">
        ${p.comments.map((c) => `<div class="comment">${avatar(c.name, c.color)}<div><b>${esc(c.name)}</b><p>${esc(c.text)}</p></div></div>`).join("")}
        <form class="comment-form" data-id="${p.id}">
          <input type="text" maxlength="200" placeholder="匿名留言…" aria-label="匿名留言" required>
          <button type="submit">留言</button>
        </form>
      </div>
    </article>`).join("");

  document.querySelectorAll(".like-btn").forEach((b) => b.addEventListener("click", () => {
    const p = posts.find((x) => x.id === b.dataset.id); if (!p) return;
    p.liked = !p.liked; p.likes += p.liked ? 1 : -1; persist(); renderPosts(); renderStats();
  }));
  document.querySelectorAll(".comment-toggle").forEach((b) => b.addEventListener("click", () => {
    state.openComments.has(b.dataset.id) ? state.openComments.delete(b.dataset.id) : state.openComments.add(b.dataset.id);
    renderPosts();
  }));
  document.querySelectorAll(".comment-form").forEach((f) => f.addEventListener("submit", (e) => {
    e.preventDefault();
    const p = posts.find((x) => x.id === f.dataset.id); if (!p) return;
    const input = f.querySelector("input"); const text = input.value.trim(); if (!text) return;
    p.comments.push({ name: myName, color: myColor, text, mine: true });
    persist(); state.openComments.add(p.id); renderPosts(); renderStats();
  }));
}

/* ---------- 聊天 ---------- */
function renderRooms() {
  $("#roomList").innerHTML = ROOMS.map((r) => {
    const msgs = chats[r.id] || [];
    const last = msgs[msgs.length - 1];
    return `<button type="button" class="room" data-room="${r.id}">
      <span class="room-icon" aria-hidden="true">${r.icon}</span>
      <span><span class="room-name">${esc(r.name)}</span><span class="room-last" style="display:block">${last ? esc(last.name) + "：" + esc(last.text) : esc(r.desc)}</span></span>
      <span class="room-count">${msgs.length} 則</span></button>`;
  }).join("");
  document.querySelectorAll("[data-room]").forEach((b) => b.addEventListener("click", () => openRoom(b.dataset.room)));
}
function openRoom(id) {
  state.room = id;
  const room = ROOMS.find((r) => r.id === id);
  $("#chatRoomTitle").textContent = room.name;
  $("#chatRoomSub").textContent = room.desc;
  showView("chatRoomView"); renderMessages();
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === "chatListView"));
}
function renderMessages() {
  const msgs = chats[state.room] || [];
  $("#messageList").innerHTML = msgs.map((m) =>
    `<div class="msg ${m.mine ? "mine" : ""}"><div class="who">${esc(m.name)}</div><p>${esc(m.text)}</p></div>`).join("");
  const el = $("#messageList"); el.scrollTop = el.scrollHeight;
}

/* ---------- 我的 ---------- */
function renderMine() {
  $("#myName").textContent = myName;
  const box = $("#myAvatar"); box.textContent = myName.slice(-1); box.style.background = myColor;
  $("#composerName").textContent = myName;
  renderStats();
}
function renderStats() {
  $("#statPosts").textContent = posts.filter((p) => p.mine).length;
  $("#statLikes").textContent = posts.filter((p) => p.liked).length;
  $("#statComments").textContent = posts.reduce((n, p) => n + p.comments.filter((c) => c.mine).length, 0);
}

/* ---------- 畫面切換 / 事件 ---------- */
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
async function init() {
  await syncRemoteOnOpen(); // 開啟時先檢查雲端是否有變更
  fillSelects(); renderChips(); renderPosts(); renderRooms(); renderMine();

  document.querySelectorAll(".nav-btn").forEach((b) => b.addEventListener("click", () => showView(b.dataset.view)));
  $("#searchInput").addEventListener("input", (e) => { state.query = e.target.value; renderPosts(); });
  $("#sortNew").addEventListener("click", () => { state.sort = "new"; $("#sortNew").classList.add("active"); $("#sortHot").classList.remove("active"); renderPosts(); });
  $("#sortHot").addEventListener("click", () => { state.sort = "hot"; $("#sortHot").classList.add("active"); $("#sortNew").classList.remove("active"); renderPosts(); });

  const openComposer = () => { $("#composer").classList.remove("hidden"); setTimeout(() => $("#postTitle").focus(), 50); };
  const closeComposer = () => $("#composer").classList.add("hidden");
  $("#fabPost").addEventListener("click", openComposer);
  $("#newPostTop").addEventListener("click", openComposer);
  $("#closeComposer").addEventListener("click", closeComposer);
  $("#composer").addEventListener("click", (e) => { if (e.target === e.currentTarget) closeComposer(); });

  $("#postForm").addEventListener("submit", (e) => {
    e.preventDefault();
    posts.unshift({
      id: "p" + Date.now(), mine: true, name: myName, color: myColor,
      category: $("#postCategory").value, area: $("#postArea").value,
      title: $("#postTitle").value.trim(), body: $("#postBody").value.trim(),
      likes: 0, liked: false, comments: [], ts: Date.now(),
    });
    persist(); closeComposer(); e.target.reset();
    state.category = "全部"; state.query = ""; $("#searchInput").value = "";
    renderChips(); renderPosts(); renderStats(); showView("boardView");
    window.scrollTo({ top: 0 });
  });

  $("#backRooms").addEventListener("click", () => { renderRooms(); showView("chatListView"); });
  $("#chatForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const text = $("#chatInput").value.trim(); if (!text || !state.room) return;
    (chats[state.room] = chats[state.room] || []).push({ name: myName, color: myColor, text, mine: true });
    $("#chatInput").value = ""; persist(); renderMessages();
    setTimeout(() => { // 示範版模擬回覆；接上後端後改為即時推播
      if (!state.room) return;
      (chats[state.room] = chats[state.room] || []).push({ name: randomName(), color: pick(COLORS), text: pick(REPLIES), mine: false });
      persist(); renderMessages();
    }, 1300);
  });

  $("#regenName").addEventListener("click", () => { myName = randomName(); myColor = pick(COLORS); persistIdentity(); renderMine(); });
  $("#resetData").addEventListener("click", () => {
    if (!confirm("清除這台裝置上的貼文與聊天紀錄，恢復範例資料？")) return;
    posts = seedPosts(); chats = seedChats(); state.openComments.clear(); persist();
    renderChips(); renderPosts(); renderRooms(); renderStats(); showView("boardView");
  });

  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}
document.addEventListener("DOMContentLoaded", init);
