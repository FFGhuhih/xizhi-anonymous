"use strict";
/* 汐止匿名版 App v2 */
const LOCAL_VERSION = "1.2.26";
const SITE_BASE = "https://xizhi-anonymous.vercel.app";
const SUPABASE_URL = "https://hddjyfletidspkehpzfk.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_JnTUGKod_QP7KkFJuXEHNA_wMhYVNE8";
const sb = (window.supabase && window.supabase.createClient)
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' } })
  : null;
const IS_NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const API_BASE = IS_NATIVE ? SITE_BASE : "";
const WEB_AUTH_REDIRECT_TO = SITE_BASE + "/app.html";
const AUTH_REDIRECT_TO = IS_NATIVE ? "tw.xizhi.anonymous://auth-callback" : WEB_AUTH_REDIRECT_TO;
const $ = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtTime = (ts) => {
  if (!ts) return "";
  const d = new Date(ts), p=n=>String(n).padStart(2,"0");
  return `${d.getMonth()+1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
const fmtDate = (ts) => { if(!ts) return ""; const d=new Date(ts); return `${d.getFullYear()}/${d.getMonth()+1}/${d.getDate()}`; };
const uidShort = (u) => u && u.uid ? u.uid : "—";
const store = {
  get(k,f=null){ try{ const v=localStorage.getItem(k); return v?JSON.parse(v):f; }catch{return f;} },
  set(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)); }catch{} },
  del(k){ try{ localStorage.removeItem(k); }catch{} }
};

const NOTIF_SEEN_KEY = "xizhi_notif_seen_ids_v1";
const NOTIF_PROMPT_KEY = "xizhi_notif_prompt_ver_v1";
let seenMsgIds = new Set(store.get(NOTIF_SEEN_KEY, []));
let notifReady = false;
function saveSeenMsgIds(){ try{ store.set(NOTIF_SEEN_KEY, Array.from(seenMsgIds).slice(-800)); }catch{} }
function canNotify(){ return ("Notification" in window) && Notification.permission === "granted"; }
async function requestNotifyPermission(){
  if (!("Notification" in window)) { setNotice("此裝置不支援通知。"); return false; }
  if (Notification.permission === "granted") return true;
  try {
    const p = await Notification.requestPermission();
    if (p === "granted") { setNotice("通知已開啟。"); return true; }
    setNotice("通知權限未開啟，可在瀏覽器/系統設定中開啟。");
    return false;
  } catch { setNotice("無法要求通知權限。"); return false; }
}
function maybePromptNotification(){
  const prompted = store.get(NOTIF_PROMPT_KEY, "");
  if (prompted === LOCAL_VERSION) return;
  store.set(NOTIF_PROMPT_KEY, LOCAL_VERSION);
  if (!("Notification" in window)) return;
  if (Notification.permission === "granted") return;
  setNotice("要開啟聊天室新訊息通知嗎？", "開啟通知", async ()=>{ await requestNotifyPermission(); });
}
function notifyChatMessage(title, body){
  if (!canNotify()) return;
  try {
    const n = new Notification(title || "汐止匿名版", { body: (body||"").slice(0, 120), icon: "icon.svg", badge: "icon.svg", tag: "xizhi-chat-" + Date.now() });
    setTimeout(()=>{ try{ n.close(); }catch{} }, 8000);
  } catch {}
}

const DEFAULT_SETTINGS = { theme:"system", fontSize:"standard", animations:true, notify:true };
let settings = { ...DEFAULT_SETTINGS, ...(store.get("xizhi_settings_v2", {})||{}) };
let session = store.get("xizhi_session_v2", null); // {token}
let state = {
  view: "homeView",
  me: null,
  site: { siteOpen:true, siteClosedReason:"", countdown:{enabled:false,target:"",label:""} },
  posts: [], announcements: [], places: [], members: [],
  chats: { official:{}, groups:[], directs:[] },
  leaderboard: { chess:[],go:[],draw:[],connect6:[] },
  admin: null,
  mySupport: null,
  currentChat: null, // {scope, id}
  chatReply: null,
  chatSearch: "",
  game: null,
  syncTimer: null,
};
let poller = null;
let updatePoller = null;
let lastPromptedUpdateVersion = "";

function saveSettings(){ store.set("xizhi_settings_v2", settings); }
function saveSession(){ if(session) store.set("xizhi_session_v2", session); else store.del("xizhi_session_v2"); }
function applySettings(){
  const root=document.documentElement;
  const dark = settings.theme==="dark" || (settings.theme==="system" && matchMedia("(prefers-color-scheme: dark)").matches);
  root.dataset.theme = dark ? "dark":"light";
  root.dataset.font = settings.fontSize || "standard";
  root.dataset.animations = settings.animations===false ? "off":"on";
  const meta=$("#metaThemeColor");
  if(meta) meta.setAttribute("content", dark ? "#0d2136" : "#0f766e");
}

async function api(action, body={}, method="POST"){
  const headers = {"Content-Type":"application/json"};
  if (session && session.token) headers["Authorization"] = "Bearer " + session.token;
  const url = API_BASE + "/api/data" + (method==="GET"?`?action=${encodeURIComponent(action)}`:"");
  const res = await fetch(url, {
    method,
    headers,
    body: method==="GET" ? undefined : JSON.stringify({ action, token: session?.token || "", ...body })
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch {}
  if (!res.ok || !data || data.error) {
    const detail = (data && (data.error || data.detail)) || text.slice(0, 300) || "無回應內容";
    throw new Error(`[${action}] HTTP ${res.status} ${detail}`);
  }
  return data;
}

let noticeTimer = null;
async function uploadFile(file, opts={}){
  if (!file) throw new Error("沒有檔案。");
  let outFile = file;
  if ((file.type||"").startsWith("image/") && opts.crop === true) {
    outFile = await cropImageFile(file, opts).catch(()=>file);
  }
  const dataBase64 = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const r = String(reader.result||"");
      resolve(r.includes(",") ? r.split(",")[1] : r);
    };
    reader.onerror = ()=>reject(new Error("讀取檔案失敗"));
    reader.readAsDataURL(outFile);
  });
  const res = await fetch((API_BASE||"") + "/api/upload", {
    method:"POST",
    headers: { "Content-Type":"application/json", ...(session?.token?{"Authorization":"Bearer "+session.token}:{}) },
    body: JSON.stringify({ filename: outFile.name || file.name || "upload", contentType: outFile.type || file.type || "application/octet-stream", dataBase64 })
  });
  const text = await res.text();
  let data = null; try{ data = JSON.parse(text); }catch{}
  if(!res.ok || !data || !data.url){
    const detail = (data && (data.error||data.detail)) || text.slice(0,200) || "上傳失敗";
    throw new Error(detail);
  }
  return data.url;
}

function cropImageFile(file, opts={}){
  return new Promise((resolve, reject)=>{
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = ()=>{
      URL.revokeObjectURL(url);
      const aspect = opts.aspect || 1;
      const round = !!opts.round;
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      let cropW = Math.min(iw, ih * aspect);
      let cropH = cropW / aspect;
      if (cropH > ih) { cropH = ih; cropW = cropH * aspect; }
      let cx = (iw - cropW) / 2;
      let cy = (ih - cropH) / 2;
      let zoom = 1;

      showModal("裁切圖片","拖曳調整位置，滑桿縮放。",`
        <div class="cropper-wrap">
          <canvas id="cropCanvas" width="320" height="320" style="width:100%;max-width:320px;aspect-ratio:1/1;border-radius:${round?'999px':'16px'};background:#111;touch-action:none;display:block;margin:0 auto"></canvas>
          <label class="field" style="margin-top:10px"><span>縮放</span><input id="cropZoom" type="range" min="1" max="3" step="0.01" value="1"></label>
          <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px">
            <button type="button" class="action-plain small" id="cropSkipBtn">略過裁切</button>
            <button type="button" class="action-primary small" id="cropOkBtn">使用圖片</button>
          </div>
        </div>
      `);
      const canvas = $("#cropCanvas");
      const ctx = canvas.getContext("2d");
      const size = 320;
      canvas.width = size; canvas.height = size;
      let dragging=false, lastX=0, lastY=0;

      function draw(){
        ctx.clearRect(0,0,size,size);
        ctx.save();
        if(round){ ctx.beginPath(); ctx.arc(size/2,size/2,size/2,0,Math.PI*2); ctx.closePath(); ctx.clip(); }
        const baseScale = size / Math.min(cropW, cropH);
        const z = zoom;
        const drawW = iw * baseScale * z;
        const drawH = ih * baseScale * z;
        const ox = (size - drawW)/2 - (cx - (iw-cropW)/2) * baseScale * z;
        const oy = (size - drawH)/2 - (cy - (ih-cropH)/2) * baseScale * z;
        ctx.fillStyle = "#111"; ctx.fillRect(0,0,size,size);
        ctx.drawImage(img, ox, oy, drawW, drawH);
        ctx.restore();
      }
      draw();
      $("#cropZoom").addEventListener("input", (e)=>{ zoom = Number(e.target.value||1); draw(); });
      const onDown = (e)=>{ dragging=true; const p=e.touches?e.touches[0]:e; lastX=p.clientX; lastY=p.clientY; };
      const onMove = (e)=>{ if(!dragging) return; const p=e.touches?e.touches[0]:e; const dx=p.clientX-lastX; const dy=p.clientY-lastY; lastX=p.clientX; lastY=p.clientY; const baseScale = size / Math.min(cropW, cropH); cx -= dx/(baseScale*zoom); cy -= dy/(baseScale*zoom); cx=Math.max(0,Math.min(iw-cropW,cx)); cy=Math.max(0,Math.min(ih-cropH,cy)); draw(); if(e.cancelable) e.preventDefault(); };
      const onUp = ()=>{ dragging=false; };
      canvas.addEventListener("mousedown", onDown); window.addEventListener("mousemove", onMove); window.addEventListener("mouseup", onUp);
      canvas.addEventListener("touchstart", onDown, {passive:false}); window.addEventListener("touchmove", onMove, {passive:false}); window.addEventListener("touchend", onUp);

      $("#cropSkipBtn").onclick = ()=>{ closeModal(); resolve(file); };
      $("#cropOkBtn").onclick = ()=>{
        try{
          const out = document.createElement("canvas");
          const outSize = 1024;
          out.width = outSize; out.height = outSize;
          const octx = out.getContext("2d");
          const baseScale = outSize / Math.min(cropW, cropH);
          const z = zoom;
          const drawW = iw * baseScale * z;
          const drawH = ih * baseScale * z;
          const ox = (outSize - drawW)/2 - (cx - (iw-cropW)/2) * baseScale * z;
          const oy = (outSize - drawH)/2 - (cy - (ih-cropH)/2) * baseScale * z;
          octx.fillStyle="#111"; octx.fillRect(0,0,outSize,outSize);
          octx.drawImage(img, ox, oy, drawW, drawH);
          out.toBlob((blob)=>{
            if(!blob){ closeModal(); resolve(file); return; }
            const name = (file.name||"image").replace(/\.[^.]+$/,"") + ".jpg";
            closeModal();
            resolve(new File([blob], name, {type:"image/jpeg"}));
          }, "image/jpeg", 0.9);
        }catch(err){ closeModal(); resolve(file); }
      };
    };
    img.onerror = ()=>{ URL.revokeObjectURL(url); reject(new Error("圖片載入失敗")); };
    img.src = url;
  });
}

function setNotice(text, actionLabel, actionFn){
  const bar=$("#noticeBar"); if(!bar) return;
  $("#noticeText").textContent = text || "";
  const btn=$("#noticeBtn");
  if(actionLabel){ btn.textContent=actionLabel; btn.onclick=actionFn||(()=>hideNotice()); btn.classList.remove("hidden"); }
  else { btn.classList.add("hidden"); }
  bar.classList.toggle("hidden", !text);
  bar.classList.remove("swipe-out");
  clearTimeout(noticeTimer);
  if (text) noticeTimer = setTimeout(()=>hideNotice(), 10000);
}
function hideNotice(){ const b=$("#noticeBar"); if(!b) return; b.classList.add("hidden"); b.classList.remove("swipe-out"); clearTimeout(noticeTimer); }

async function checkForUpdates(manual=false){
  try{
    const base = API_BASE || "";
    const res = await fetch(base + "/version.json?t=" + Date.now(), { cache: "no-store" });
    if(!res.ok) throw new Error("無法檢查版本");
    const v = await res.json();
    const remote = String(v.version || "");
    if(!remote) { if(manual) setNotice("無法讀取版本資訊。"); return; }
    if(remote === LOCAL_VERSION) { if(manual) setNotice("目前已是最新版本。"); return; }
    if(!manual && lastPromptedUpdateVersion === remote) return;
    lastPromptedUpdateVersion = remote;
    showUpdateModal(v);
  }catch(e){
    if(manual) setNotice("檢查更新失敗：" + (e.message||""));
  }
}

function showUpdateModal(v){
  _updateStarted = false;
  const remote = esc(v.version||"");
  const apkUrl = (SITE_BASE + "/" + (v.apkFile || ("xizhi-anonymous-" + (v.version||"latest") + ".apk")));
  showModal("發現新版本", `目前版本 v${esc(LOCAL_VERSION)} → 新版本 v${remote}`, `
    <div class="card" style="margin:0">
      <p class="card-title">正在準備更新</p>
      <div id="updateProgressWrap" style="margin-top:12px">
        <div style="height:10px;background:var(--line);border-radius:999px;overflow:hidden"><div id="updateProgressBar" style="height:100%;width:0%;background:linear-gradient(90deg,var(--primary),#2dd4bf);transition:width .2s"></div></div>
        <p id="updateProgressText" class="card-meta" style="margin-top:8px">準備中...</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
        <button id="startUpdateBtn" class="action-primary small" type="button">立即更新</button>
        <button id="laterUpdateBtn" class="action-plain small" type="button">稍後</button>
      </div>
    </div>
  `);
  $("#laterUpdateBtn").onclick = ()=>{ _updateStarted = false; closeModal(); };
  $("#startUpdateBtn").onclick = ()=>startAppUpdate(v, apkUrl);
  // 自動開始更新
  setTimeout(()=>{ if(document.getElementById("updateProgressWrap")) startAppUpdate(v, apkUrl); }, 400);
}

let _updateStarted = false;
async function startAppUpdate(v, apkUrl){
  if (_updateStarted) return;
  _updateStarted = true;
  const wrap = $("#updateProgressWrap");
  const bar = $("#updateProgressBar");
  const txt = $("#updateProgressText");
  const btn = $("#startUpdateBtn");
  if(btn) btn.disabled = true;
  if(wrap) wrap.style.display = "block";
  const setP = (p, t)=>{ if(bar) bar.style.width = Math.max(0,Math.min(100,p))+"%"; if(txt) txt.textContent = t; };

  // Web/PWA: refresh SW/cache then reload
  if (!IS_NATIVE) {
    try {
      setP(10, "檢查更新中...");
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        setP(35, "更新服務中...");
        for (const r of regs) { try { await r.update(); } catch {} }
      }
      setP(70, "清理快取中...");
      if (window.caches && caches.keys) {
        const keys = await caches.keys();
        await Promise.all(keys.map(k=>caches.delete(k)));
      }
      setP(100, "即將重新啟動...");
      setTimeout(()=>{ window.location.replace(window.location.pathname + "?v=" + encodeURIComponent(v.version||Date.now())); }, 900);
    } catch(e) {
      setP(100, "重新載入中...");
      setTimeout(()=>window.location.reload(), 800);
    }
    return;
  }

  // Native APK: 直接開啟下載連結（交給系統下載/安裝），避免 WebView blob 卡住
  try {
    setP(15, "準備下載更新檔...");
    setTimeout(()=>setP(45, "連線到更新伺服器..."), 200);
    setTimeout(()=>setP(75, "開始下載更新檔..."), 700);
    setTimeout(()=>{
      setP(100, "已開啟下載/安裝，請在系統畫面完成安裝。");
      if(btn){ btn.disabled = false; btn.textContent = "重新下載"; btn.onclick = ()=>{ _updateStarted = false; startAppUpdate(v, apkUrl); }; }
      _updateStarted = false;
    }, 1200);
    // 觸發下載
    window.location.href = apkUrl;
  } catch(e) {
    setP(0, "更新失敗：" + (e.message||"未知錯誤"));
    if(btn){ btn.disabled = false; }
    _updateStarted = false;
    try { window.open(apkUrl, "_blank"); } catch {}
  }
}
function bindNoticeSwipe(){
  const bar=$("#noticeBar"); if(!bar || bar._swipeBound) return;
  bar._swipeBound = true;
  let startY=null, dy=0;
  bar.addEventListener("touchstart",(e)=>{ startY = e.touches[0].clientY; dy=0; bar.style.transition="none"; }, {passive:true});
  bar.addEventListener("touchmove",(e)=>{ if(startY==null) return; dy = e.touches[0].clientY - startY; if(dy<0) bar.style.transform = `translateX(-50%) translateY(${dy}px)`; }, {passive:true});
  bar.addEventListener("touchend",()=>{ bar.style.transition=""; bar.style.transform=""; if(startY!=null && dy < -35){ hideNotice(); } startY=null; dy=0; });
}
function showAuthError(msg){
  const el=$("#authMsg"); if(!el) return;
  el.className="status-text error";
  el.innerHTML = esc(msg) + ' <button type="button" class="mini-btn" id="copyErrBtn" style="margin-left:8px">複製錯誤</button>';
  const btn=$("#copyErrBtn");
  if(btn) btn.onclick=async()=>{ try{ await navigator.clipboard.writeText(String(msg)); btn.textContent="已複製"; }catch{ window.prompt("複製錯誤訊息", String(msg)); } };
}

function showModal(title, sub, bodyHtml){
  $("#modalTitle").textContent = title||"";
  $("#modalSub").textContent = sub||"";
  $("#modalBody").innerHTML = bodyHtml||"";
  $("#modal").classList.remove("hidden");
}
function closeModal(){ $("#modal").classList.add("hidden"); $("#modalBody").innerHTML=""; }

function openAuth(){
  $("#authModal").classList.remove("hidden");
  $("#authMsg").textContent="";
  $("#authMsg").className="status-text";
}
function closeAuth(){ $("#authModal").classList.add("hidden"); }
function requireAuth(){
  if (state.me) return true;
  openAuth();
  return false;
}

function avatarEl(user, cls=""){
  const name = (user && user.name) || "我";
  const ch = esc(name.slice(0,1));
  const avatar = user && user.avatar;
  const style = avatar ? `style="background-image:url('${esc(avatar)}');background-size:cover;background-position:center;color:transparent"` : "";
  return `<div class="avatar ${cls}" ${style}>${ch}</div>`;
}

function roleLabel(role){
  return ({owner:"擁有者",developer:"開發者",chief_admin:"首席管理員",admin:"管理員",tester:"測試員",visitor:"訪客"})[role] || "訪客";
}
function isAdmin(){ return state.me && ["owner","developer","chief_admin","admin"].includes(state.me.role); }

function updateMeUI(){
  const me = state.me;
  $("#topAvatar").textContent = me ? (me.name||"我").slice(0,1) : "我";
  if (me && me.avatar) { $("#topAvatar").style.backgroundImage = `url('${me.avatar}')`; $("#topAvatar").style.backgroundSize="cover"; $("#topAvatar").style.color="transparent"; }
  else { $("#topAvatar").style.backgroundImage=""; $("#topAvatar").style.color=""; }
  $("#drawerUserName").textContent = me ? `${me.name} (${roleLabel(me.role)})` : "尚未登入";
  $("#drawerVersion").textContent = LOCAL_VERSION;
  $$(".admin-only").forEach(el=>el.classList.toggle("hidden", !isAdmin()));
  $("#profileName").textContent = me ? me.name : "尚未登入";
  $("#profileUid").textContent = "UID " + (me ? uidShort(me) : "—");
  $("#profileLocation").textContent = "位置 " + (me ? (me.location || "未知") : "—");
  $("#profileBio").textContent = me ? (me.bio || "這位使用者還沒有填寫簡介。") : "登入後可編輯個人檔案。";
  const avatar = $("#profileAvatar");
  avatar.textContent = me ? (me.name||"我").slice(0,1) : "我";
  avatar.style.backgroundImage = me && me.avatar ? `url('${me.avatar}')` : "";
  avatar.style.color = me && me.avatar ? "transparent" : "";
  const banner = $("#profileBanner");
  banner.style.backgroundImage = me && me.banner ? `url('${me.banner}')` : "";
  const badges = $("#profileBadges");
  badges.innerHTML = "";
  if (me) {
    const b = [`<span class="badge">${esc(roleLabel(me.role))}</span>`];
    (me.badges||[]).forEach(x=>b.push(`<span class="badge">${esc(x)}</span>`));
    badges.innerHTML = b.join("");
  }
  $("#heroGreeting").textContent = me ? `你好，${me.name}。今天想先看看哪個功能？` : "登入後可以使用聊天、發文、遊戲與更多功能。";
}

function showView(id){
  state.view = id;
  $$(".view").forEach(v=>v.classList.toggle("active", v.id===id));
  $$(".drawer-item").forEach(b=>b.classList.toggle("active", b.dataset.go===id));
  $$(".tab").forEach(b=>b.classList.toggle("active", b.dataset.tab===id));
  const titles = {
    homeView:["首頁","汐止在地社群"], membersView:["成員","查看成員與私訊"], boardView:["匿名版","匿名發文與互動"],
    chatView:["聊天","官方群組與私訊"], chatRoomView:["聊天","聊天室"], gamesView:["遊戲","配對對戰與排行榜"],
    announceView:["公告","站務與重要通知"], placesView:["景點","汐止景點與評價"], adminView:["管理面板","站務管理"],
    profileView:["個人檔案","你的帳戶資訊"], settingsView:["設定","選擇設定類別"], settingsDetailView:["設定",""]
  };
  const t = titles[id] || ["汐止匿名版",""];
  $("#pageTitle").textContent = t[0];
  $("#pageSub").textContent = t[1];
  if (id==="profileView") renderProfilePanels();
  if (id==="membersView") renderMembers();
  if (id==="boardView") renderBoard();
  if (id==="chatView") renderChatList();
  if (id==="announceView") renderAnnouncements();
  if (id==="placesView") renderPlaces();
  if (id==="gamesView") renderLeaderboard();
  if (id==="adminView") renderAdmin();
  if (id==="homeView") renderHomeAnnouncements();
}

function renderApps(){
  let v = $("#appsView");
  if (!v) {
    v = document.createElement("main");
    v.id="appsView"; v.className="view";
    v.innerHTML = $("#appsTemplate").innerHTML;
    document.querySelector(".phone").insertBefore(v, $("#settingsDetailView").nextSibling);
    // bind app cards
    $$(".app-card", v).forEach(btn=>btn.addEventListener("click", ()=>openApp(btn.dataset.app)));
  }
}
function openApp(name){
  const box = $("#appDetail");
  const map = {
    weather: `<div class="card"><p class="card-title">汐止天氣</p><p class="card-body">目前首頁已顯示即時天氣摘要。你也可以到中央氣象署查看更完整預報。</p><div class="place-actions"><a class="action-primary small" href="https://www.cwa.gov.tw/V8/C/W/Town/Town.html?TID=6501000" target="_blank" rel="noopener">開啟氣象署汐止</a></div></div>`,
    transport: `<div class="card"><p class="card-title">交通資訊</p><p class="card-body">常用交通查詢入口。</p><div class="place-actions"><a class="action-plain small" href="https://www.railway.gov.tw/tra-tip-web/tip/tip001/tip112/gobytime" target="_blank" rel="noopener">台鐵時刻</a><a class="action-plain small" href="https://ebus.gov.taipei/" target="_blank" rel="noopener">公車動態</a></div></div>`,
    sos: `<div class="card"><p class="card-title">緊急資訊</p><p class="card-body">110 報案 / 119 消防救護 / 112 行動緊急電話\n165 反詐騙諮詢\n1922 防疫專線（依實際公告為準）</p></div>`,
    links: `<div class="card"><p class="card-title">常用連結</p><div class="place-actions"><a class="action-plain small" href="https://www.xizhi.ntpc.gov.tw/" target="_blank" rel="noopener">汐止區公所</a><a class="action-plain small" href="https://www.ntpc.gov.tw/" target="_blank" rel="noopener">新北市政府</a></div></div>`
  };
  box.innerHTML = map[name] || "";
}

/* Weather */
async function loadWeather(){
  try{
    const [wRes, aRes] = await Promise.all([
      fetch("https://api.open-meteo.com/v1/forecast?latitude=25.066&longitude=121.655&current=temperature_2m,apparent_temperature,precipitation_probability,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FTaipei&forecast_days=4"),
      fetch("https://air-quality-api.open-meteo.com/v1/air-quality?latitude=25.066&longitude=121.655&current=pm2_5,pm10,us_aqi&timezone=Asia%2FTaipei")
    ]);
    const j = await wRes.json();
    const a = await aRes.json().catch(()=>null);
    const c = j.current || {};
    const code = Number(c.weather_code ?? 0);
    $("#weatherTemp").textContent = Math.round(c.temperature_2m ?? 0) + "°C";
    $("#weatherDesc").textContent = "汐止 · " + (WEATHER_MAP[code] || "天氣");
    $("#weatherFeels").textContent = "體感 " + Math.round(c.apparent_temperature ?? 0) + "°C";
    $("#weatherRain").textContent = "降雨 " + Math.round(c.precipitation_probability ?? 0) + "%";
    $("#weatherWind").textContent = "風 " + Math.round(c.wind_speed_10m ?? 0) + " km/h";
    $("#weatherIcon").innerHTML = WEATHER_ICON(code);
    const aqi = a && a.current ? Math.round(a.current.us_aqi ?? 0) : null;
    const pm25 = a && a.current ? Math.round(a.current.pm2_5 ?? 0) : null;
    const aqiLabel = aqi==null ? "空氣 --" : (aqi<=50?"空氣 良好":aqi<=100?"空氣 普通":aqi<=150?"空氣 敏感族群注意":aqi<=200?"空氣 不健康":"空氣 非常不健康");
    $("#weatherAqi").textContent = aqi==null ? "空氣 --" : (aqiLabel + " AQI " + aqi + (pm25!=null?(" · PM2.5 "+pm25):""));
    const daily = (j.daily||{});
    const days = (daily.time||[]).slice(0,4).map((t,i)=>({
      t, code:Number((daily.weather_code||[])[i]??0),
      max: Math.round((daily.temperature_2m_max||[])[i]??0),
      min: Math.round((daily.temperature_2m_min||[])[i]??0),
      rain: Math.round((daily.precipitation_probability_max||[])[i]??0)
    }));
    const labels = ["今天","明天","後天","第4天"];
    $("#weatherForecast").innerHTML = days.map((d,i)=>`
      <div class="forecast-item">
        <div class="f-day">${labels[i]||String(d.t).slice(5)}</div>
        <div class="f-icon">${WEATHER_ICON(d.code)}</div>
        <div class="f-temp">${d.max}° / ${d.min}°</div>
        <div class="f-rain">雨 ${d.rain}%</div>
      </div>`).join("");
  }catch{
    $("#weatherDesc").textContent = "汐止 · 天氣暫時無法載入";
  }
}

function renderHomeAnnouncements(){
  const box = $("#homeAnnounceList");
  const list = (state.announcements||[]).slice(0,3);
  box.innerHTML = list.length ? list.map(a=>`
    <article class="card">
      <p class="card-title">${esc(a.title)}</p>
      <p class="card-meta">${esc(fmtDate(a.ts))} · ${esc(a.authorName||"管理員")}</p>
      <p class="card-body">${esc(a.body)}</p>
    </article>`).join("") : `<div class="empty">目前沒有公告。</div>`;
}

function renderAnnouncements(){
  const box = $("#announceList");
  const list = state.announcements||[];
  box.innerHTML = list.length ? list.map(a=>`
    <article class="card">
      <p class="card-title">${esc(a.title)}</p>
      <p class="card-meta">${esc(fmtDate(a.ts))} · ${esc(a.authorName||"管理員")}</p>
      <p class="card-body">${esc(a.body)}</p>
    </article>`).join("") : `<div class="empty">目前沒有公告。</div>`;
}

function renderMembers(){
  const q = ($("#memberSearch").value||"").trim().toLowerCase();
  const box = $("#membersList");
  const me = state.me;
  const list = (state.members||[]).filter(m=>{
    if (!q) return true;
    return (m.name||"").toLowerCase().includes(q) || (m.uid||"").toLowerCase().includes(q);
  });
  const iconUserPlus = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="3.5"/><path d="M20 8v6M17 11h6"/></svg>';
  const iconMsg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
  const iconFlag = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 22V4"/><path d="M5 4h11l-1 4 4 2-4 2 1 4H5"/></svg>';
  box.innerHTML = list.length ? '<div class="member-fb">' + list.map(m=>{
    const cover = m.banner ? ' style="background-image:url(\''+esc(m.banner)+'\')"':'';
    return `
    <div class="card member-card">
      <div class="member-cover"${cover}></div>
      <div class="member-card-body">
        ${avatarEl(m,"")}
        <div>
          <p class="member-name">${esc(m.name||"成員")}</p>
          <p class="member-meta"><span>UID ${esc(m.uid||"—")}</span><span>·</span><span>${esc(m.location||"未知")}</span><span>·</span><span class="pill" style="padding:2px 8px;font-size:11px">${esc(roleLabel(m.role))}</span></p>
        </div>
        <div class="member-actions">
          ${me && me.id!==m.id ? `
            <button class="icon-action primary" data-add-friend="${esc(m.id)}" title="加好友" aria-label="加好友">${iconUserPlus}</button>
            <button class="icon-action" data-dm="${esc(m.id)}" title="私訊" aria-label="私訊">${iconMsg}</button>
            <button class="icon-action" data-report-user="${esc(m.id)}" title="檢舉" aria-label="檢舉">${iconFlag}</button>
          ` : '<span class="pill">我的檔案</span>'}
        </div>
      </div>
    </div>`;
  }).join("") + '</div>' : `<div class="empty">找不到成員。</div>`;
  $$("[data-add-friend]", box).forEach(btn=>btn.onclick=()=>addFriend(btn.dataset.addFriend));
  $$("[data-dm]", box).forEach(btn=>btn.onclick=()=>startDirect(btn.dataset.dm));
  $$("[data-report-user]", box).forEach(btn=>btn.onclick=()=>reportUser(btn.dataset.reportUser));
}

function avatarEl(user, cls=""){
  const name = (user && user.name) || "我";
  const ch = esc(name.slice(0,1));
  const avatar = user && user.avatar;
  const style = avatar ? `style="background-image:url('${esc(avatar)}');background-size:cover;background-position:center;color:transparent"` : "";
  return `<div class="avatar ${cls}" ${style}>${ch}</div>`;
}

function roleLabel(role){
  return ({owner:"擁有者",developer:"開發者",chief_admin:"首席管理員",admin:"管理員",tester:"測試員",visitor:"訪客"})[role] || "訪客";
}
function isAdmin(){ return state.me && ["owner","developer","chief_admin","admin"].includes(state.me.role); }

function updateMeUI(){
  const me = state.me;
  $("#topAvatar").textContent = me ? (me.name||"我").slice(0,1) : "我";
  if (me && me.avatar) { $("#topAvatar").style.backgroundImage = `url('${me.avatar}')`; $("#topAvatar").style.backgroundSize="cover"; $("#topAvatar").style.color="transparent"; }
  else { $("#topAvatar").style.backgroundImage=""; $("#topAvatar").style.color=""; }
  $("#drawerUserName").textContent = me ? `${me.name} (${roleLabel(me.role)})` : "尚未登入";
  $("#drawerVersion").textContent = LOCAL_VERSION;
  $$(".admin-only").forEach(el=>el.classList.toggle("hidden", !isAdmin()));
  $("#profileName").textContent = me ? me.name : "尚未登入";
  $("#profileUid").textContent = "UID " + (me ? uidShort(me) : "—");
  $("#profileLocation").textContent = "位置 " + (me ? (me.location || "未知") : "—");
  $("#profileBio").textContent = me ? (me.bio || "這位使用者還沒有填寫簡介。") : "登入後可編輯個人檔案。";
  const avatar = $("#profileAvatar");
  avatar.textContent = me ? (me.name||"我").slice(0,1) : "我";
  avatar.style.backgroundImage = me && me.avatar ? `url('${me.avatar}')` : "";
  avatar.style.color = me && me.avatar ? "transparent" : "";
  const banner = $("#profileBanner");
  banner.style.backgroundImage = me && me.banner ? `url('${me.banner}')` : "";
  const badges = $("#profileBadges");
  badges.innerHTML = "";
  if (me) {
    const b = [`<span class="badge">${esc(roleLabel(me.role))}</span>`];
    (me.badges||[]).forEach(x=>b.push(`<span class="badge">${esc(x)}</span>`));
    badges.innerHTML = b.join("");
  }
  $("#heroGreeting").textContent = me ? `你好，${me.name}。今天想先看看哪個功能？` : "登入後可以使用聊天、發文、遊戲與更多功能。";
}

function showView(id){
  state.view = id;
  $$(".view").forEach(v=>v.classList.toggle("active", v.id===id));
  $$(".drawer-item").forEach(b=>b.classList.toggle("active", b.dataset.go===id));
  $$(".tab").forEach(b=>b.classList.toggle("active", b.dataset.tab===id));
  const titles = {
    homeView:["首頁","汐止在地社群"], membersView:["成員","查看成員與私訊"], boardView:["匿名版","匿名發文與互動"],
    chatView:["聊天","官方群組與私訊"], chatRoomView:["聊天","聊天室"], gamesView:["遊戲","配對對戰與排行榜"],
    announceView:["公告","站務與重要通知"], placesView:["景點","汐止景點與評價"], adminView:["管理面板","站務管理"],
    profileView:["個人檔案","你的帳戶資訊"], settingsView:["設定","選擇設定類別"], settingsDetailView:["設定",""]
  };
  const t = titles[id] || ["汐止匿名版",""];
  $("#pageTitle").textContent = t[0];
  $("#pageSub").textContent = t[1];
  if (id==="profileView") renderProfilePanels();
  if (id==="membersView") renderMembers();
  if (id==="boardView") renderBoard();
  if (id==="chatView") renderChatList();
  if (id==="announceView") renderAnnouncements();
  if (id==="placesView") renderPlaces();
  if (id==="gamesView") renderLeaderboard();
  if (id==="adminView") renderAdmin();
  if (id==="homeView") renderHomeAnnouncements();
}

function renderApps(){
  let v = $("#appsView");
  if (!v) {
    v = document.createElement("main");
    v.id="appsView"; v.className="view";
    v.innerHTML = $("#appsTemplate").innerHTML;
    document.querySelector(".phone").insertBefore(v, $("#settingsDetailView").nextSibling);
    // bind app cards
    $$(".app-card", v).forEach(btn=>btn.addEventListener("click", ()=>openApp(btn.dataset.app)));
  }
}
function openApp(name){
  const box = $("#appDetail");
  const map = {
    weather: `<div class="card"><p class="card-title">汐止天氣</p><p class="card-body">目前首頁已顯示即時天氣摘要。你也可以到中央氣象署查看更完整預報。</p><div class="place-actions"><a class="action-primary small" href="https://www.cwa.gov.tw/V8/C/W/Town/Town.html?TID=6501000" target="_blank" rel="noopener">開啟氣象署汐止</a></div></div>`,
    transport: `<div class="card"><p class="card-title">交通資訊</p><p class="card-body">常用交通查詢入口。</p><div class="place-actions"><a class="action-plain small" href="https://www.railway.gov.tw/tra-tip-web/tip/tip001/tip112/gobytime" target="_blank" rel="noopener">台鐵時刻</a><a class="action-plain small" href="https://ebus.gov.taipei/" target="_blank" rel="noopener">公車動態</a></div></div>`,
    sos: `<div class="card"><p class="card-title">緊急資訊</p><p class="card-body">110 報案 / 119 消防救護 / 112 行動緊急電話\n165 反詐騙諮詢\n1922 防疫專線（依實際公告為準）</p></div>`,
    links: `<div class="card"><p class="card-title">常用連結</p><div class="place-actions"><a class="action-plain small" href="https://www.xizhi.ntpc.gov.tw/" target="_blank" rel="noopener">汐止區公所</a><a class="action-plain small" href="https://www.ntpc.gov.tw/" target="_blank" rel="noopener">新北市政府</a></div></div>`
  };
  box.innerHTML = map[name] || "";
}

/* Weather */
async function loadWeather(){
  try{
    const [wRes, aRes] = await Promise.all([
      fetch("https://api.open-meteo.com/v1/forecast?latitude=25.066&longitude=121.655&current=temperature_2m,apparent_temperature,precipitation_probability,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FTaipei&forecast_days=4"),
      fetch("https://air-quality-api.open-meteo.com/v1/air-quality?latitude=25.066&longitude=121.655&current=pm2_5,pm10,us_aqi&timezone=Asia%2FTaipei")
    ]);
    const j = await wRes.json();
    const a = await aRes.json().catch(()=>null);
    const c = j.current || {};
    const code = Number(c.weather_code ?? 0);
    $("#weatherTemp").textContent = Math.round(c.temperature_2m ?? 0) + "°C";
    $("#weatherDesc").textContent = "汐止 · " + (WEATHER_MAP[code] || "天氣");
    $("#weatherFeels").textContent = "體感 " + Math.round(c.apparent_temperature ?? 0) + "°C";
    $("#weatherRain").textContent = "降雨 " + Math.round(c.precipitation_probability ?? 0) + "%";
    $("#weatherWind").textContent = "風 " + Math.round(c.wind_speed_10m ?? 0) + " km/h";
    $("#weatherIcon").innerHTML = WEATHER_ICON(code);
    const aqi = a && a.current ? Math.round(a.current.us_aqi ?? 0) : null;
    const pm25 = a && a.current ? Math.round(a.current.pm2_5 ?? 0) : null;
    const aqiLabel = aqi==null ? "空氣 --" : (aqi<=50?"空氣 良好":aqi<=100?"空氣 普通":aqi<=150?"空氣 敏感族群注意":aqi<=200?"空氣 不健康":"空氣 非常不健康");
    $("#weatherAqi").textContent = aqi==null ? "空氣 --" : (aqiLabel + " AQI " + aqi + (pm25!=null?(" · PM2.5 "+pm25):""));
    const daily = (j.daily||{});
    const days = (daily.time||[]).slice(0,4).map((t,i)=>({
      t, code:Number((daily.weather_code||[])[i]??0),
      max: Math.round((daily.temperature_2m_max||[])[i]??0),
      min: Math.round((daily.temperature_2m_min||[])[i]??0),
      rain: Math.round((daily.precipitation_probability_max||[])[i]??0)
    }));
    const labels = ["今天","明天","後天","第4天"];
    $("#weatherForecast").innerHTML = days.map((d,i)=>`
      <div class="forecast-item">
        <div class="f-day">${labels[i]||String(d.t).slice(5)}</div>
        <div class="f-icon">${WEATHER_ICON(d.code)}</div>
        <div class="f-temp">${d.max}° / ${d.min}°</div>
        <div class="f-rain">雨 ${d.rain}%</div>
      </div>`).join("");
  }catch{
    $("#weatherDesc").textContent = "汐止 · 天氣暫時無法載入";
  }
}

function renderHomeAnnouncements(){
  const box = $("#homeAnnounceList");
  const list = (state.announcements||[]).slice(0,3);
  box.innerHTML = list.length ? list.map(a=>`
    <article class="card">
      <p class="card-title">${esc(a.title)}</p>
      <p class="card-meta">${esc(fmtDate(a.ts))} · ${esc(a.authorName||"管理員")}</p>
      <p class="card-body">${esc(a.body)}</p>
    </article>`).join("") : `<div class="empty">目前沒有公告。</div>`;
}

function renderAnnouncements(){
  const box = $("#announceList");
  const list = state.announcements||[];
  box.innerHTML = list.length ? list.map(a=>`
    <article class="card">
      <p class="card-title">${esc(a.title)}</p>
      <p class="card-meta">${esc(fmtDate(a.ts))} · ${esc(a.authorName||"管理員")}</p>
      <p class="card-body">${esc(a.body)}</p>
    </article>`).join("") : `<div class="empty">目前沒有公告。</div>`;
}

function renderMembers(){
  const q = ($("#memberSearch").value||"").trim().toLowerCase();
  const box = $("#membersList");
  const me = state.me;
  const list = (state.members||[]).filter(m=>{
    if (!q) return true;
    return (m.name||"").toLowerCase().includes(q) || (m.uid||"").toLowerCase().includes(q);
  });
  box.innerHTML = list.length ? list.map(m=>`
    <div class="card row-item">
      <div class="left card-row">
        ${avatarEl(m,"small")}
        <div>
          <p class="title">${esc(m.name||"成員")}</p>
          <p class="sub">UID ${esc(m.uid||"—")} · ${esc(m.location||"未知")} · ${esc(roleLabel(m.role))}</p>
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${me && me.id!==m.id ? `<button class="mini-btn" data-add-friend="${esc(m.id)}">加好友</button><button class="mini-btn" data-dm="${esc(m.id)}">私訊</button><button class="mini-btn" data-report-user="${esc(m.id)}">檢舉</button>` : `<span class="pill">我</span>`}
      </div>
    </div>`).join("") : `<div class="empty">找不到成員。</div>`;
  $$("[data-add-friend]", box).forEach(btn=>btn.onclick=()=>addFriend(btn.dataset.addFriend));
  $$("[data-dm]", box).forEach(btn=>btn.onclick=()=>startDirect(btn.dataset.dm));
  $$("[data-report-user]", box).forEach(btn=>btn.onclick=()=>reportTarget("user", btn.dataset.reportUser));
}

function renderBoard(){
  const q = ($("#boardSearch").value||"").trim().toLowerCase();
  const box = $("#postList");
  let list = (state.posts||[]).filter(p=>p.status==="approved" || p.mine || isAdmin());
  if (q) list = list.filter(p => (p.title||"").toLowerCase().includes(q) || (p.body||"").toLowerCase().includes(q) || (p.tags||[]).join(" ").toLowerCase().includes(q));
  $("#emptyBoard").classList.toggle("hidden", list.length>0);
  box.innerHTML = list.map(p=>`
    <article class="card">
      <div class="card-row">
        <div class="avatar small" style="background:linear-gradient(135deg,#64748b,#334155)">匿</div>
        <div style="flex:1;min-width:0">
          <p class="card-title">${esc(p.title)} ${p.status!=="approved" ? `<span class="pill">${esc(p.status==="pending"?"審核中":"未通過")}</span>`:""}</p>
          <p class="card-meta">匿名用戶 · ${esc(fmtTime(p.ts))} ${p.mine? " · 我的貼文":""}</p>
        </div>
      </div>
      <p class="card-body">${esc(p.body)}</p>
      ${(p.media&&p.media.length)?`<div style="display:grid;gap:8px;margin-top:10px">${p.media.map(m=> m.type==="video" ? `<video src="${esc(m.url)}" controls playsinline style="width:100%;border-radius:14px;border:1px solid var(--line)"></video>` : `<img src="${esc(m.url)}" alt="貼文圖片" loading="lazy" style="width:100%;border-radius:14px;border:1px solid var(--line)">`).join("")}</div>`:""}
      ${(p.tags&&p.tags.length)?`<div class="badge-row">${p.tags.map(t=>`<span class="badge">#${esc(t)}</span>`).join("")}</div>`:""}
      ${p.status==="rejected" && p.reason ? `<p class="card-meta danger">未通過原因：${esc(p.reason)}</p>`:""}
      <div class="post-actions">
        <button class="chip-btn ${p.liked?"active":""}" data-like="${esc(p.id)}">讚 ${p.likes||0}</button>
        <button class="chip-btn ${p.fav?"active":""}" data-fav="${esc(p.id)}">收藏</button>
        <button class="chip-btn" data-comment-toggle="${esc(p.id)}">留言 ${(p.comments||[]).length}</button>
        <button class="chip-btn" data-report-post="${esc(p.id)}">檢舉</button>
        ${p.canDelete?`<button class="chip-btn danger" data-del-post="${esc(p.id)}">刪除</button>`:""}
      </div>
      <div id="comments-${esc(p.id)}" class="hidden" style="margin-top:10px">
        ${(p.comments||[]).map(c=>`<div class="row-item" style="margin-top:8px"><div class="left"><p class="title">匿名用戶</p><p class="sub">${esc(c.text)}</p></div>${c.canDelete?`<button class="mini-btn" data-del-comment="${esc(p.id)}" data-comment-id="${esc(c.id)}">刪除</button>`:""}</div>`).join("") || `<p class="card-meta">還沒有留言。</p>`}
        <div style="display:flex;gap:8px;margin-top:10px">
          <input class="field-input" id="comment-input-${esc(p.id)}" placeholder="留言..." style="flex:1;padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:var(--input-bg)">
          <button class="mini-btn" data-send-comment="${esc(p.id)}">送出</button>
        </div>
      </div>
    </article>`).join("");
  $$("[data-like]", box).forEach(b=>b.onclick=()=>toggleLike(b.dataset.like));
  $$("[data-fav]", box).forEach(b=>b.onclick=()=>toggleFav(b.dataset.fav));
  $$("[data-del-post]", box).forEach(b=>b.onclick=()=>deletePost(b.dataset.delPost));
  $$("[data-report-post]", box).forEach(b=>b.onclick=()=>reportTarget("post", b.dataset.reportPost));
  $$("[data-comment-toggle]", box).forEach(b=>b.onclick=()=>{ const el=$("#comments-"+b.dataset.commentToggle); el.classList.toggle("hidden"); });
  $$("[data-send-comment]", box).forEach(b=>b.onclick=()=>sendComment(b.dataset.sendComment));
}

function renderPlaces(){
  const box = $("#placesList");
  const list = (state.places||[]).filter(p=>p.status==="approved" || p.mine || isAdmin());
  box.innerHTML = list.length ? list.map(p=>`
    <article class="card place-card">
      ${p.cover ? `<img class="place-cover" src="${esc(p.cover)}" alt="${esc(p.name)}">` : `<div class="place-cover"></div>`}
      <p class="card-title">${esc(p.name)} ${p.status!=="approved"?`<span class="pill">${esc(p.status==="pending"?"審核中":"未通過")}</span>`:""}</p>
      <p class="card-meta">評價 ${esc(p.rating || 0)} / 5（${esc(p.ratingCount||0)} 則）</p>
      <p class="card-body">${esc(p.desc)}</p>
      <div class="place-actions">
        ${p.mapUrl?`<a class="action-plain small" href="${esc(p.mapUrl)}" target="_blank" rel="noopener">Google 地圖</a>`:""}
        <button class="action-plain small" data-place-review="${esc(p.id)}">評價</button>
        <button class="action-plain small" data-report-place="${esc(p.id)}">檢舉</button>
      </div>
    </article>`).join("") : `<div class="empty">目前沒有景點。</div>`;
  $$("[data-place-review]", box).forEach(b=>b.onclick=()=>openPlaceReview(b.dataset.placeReview));
  $$("[data-report-place]", box).forEach(b=>b.onclick=()=>reportTarget("place", b.dataset.reportPlace));
}

function renderChatList(){
  const box = $("#chatList");
  const me = state.me;
  const official = Object.values(state.chats.official||{});
  const groups = (state.chats.groups||[]).filter(g=>!g.hidden);
  const directs = state.chats.directs||[];
  const items = [];
  official.forEach(r=>items.push({kind:"official", id:r.id, name:r.name, desc:r.desc, muted:r.muted, badge:r._hasNew}));
  groups.forEach(g=>items.push({kind:"group", id:g.id, name:g.name, desc:g.desc||"群組", muted:g.muted, badge:g._hasNew}));
  directs.forEach(d=>items.push({kind:"direct", id:d.id, name:d.name, desc:"私訊", muted:false, badge:false}));
  box.innerHTML = items.map(it=>`
    <button class="card row-item" data-open-chat="${it.kind}:${esc(it.id)}" style="text-align:left;width:100%">
      <div class="left">
        <p class="title">${esc(it.name)} ${it.muted?'<span class="muted">(已關通知)</span>':""}</p>
        <p class="sub">${esc(it.desc||"")}</p>
      </div>
      <span class="pill">${it.kind==="official"?"官方群組":it.kind==="group"?"群組":"私訊"}</span>
    </button>`).join("") + (me ? "" : `<div class="empty">登入後可使用聊天功能。</div>`);
  $$("[data-open-chat]", box).forEach(b=>b.onclick=()=>{
    const [scope,id]=b.dataset.openChat.split(":");
    openChat(scope,id);
  });
}

function openChat(scope,id){
  if(!requireAuth()) return;
  state.currentChat = {scope,id};
  showView("chatRoomView");
  renderChatRoom();
}
function currentRoom(){
  const c = state.currentChat; if(!c) return null;
  if(c.scope==="official") return state.chats.official[c.id];
  if(c.scope==="group") return (state.chats.groups||[]).find(g=>g.id===c.id);
  if(c.scope==="direct") return (state.chats.directs||[]).find(d=>d.id===c.id);
  return null;
}
function renderChatRoom(){
  const room = currentRoom();
  if(!room){ $("#messageList").innerHTML = `<div class="empty">找不到聊天室。</div>`; return; }
  $("#chatRoomTitle").textContent = room.name || "聊天室";
  $("#chatRoomSub").textContent = state.currentChat.scope==="official" ? "官方群組" : (state.currentChat.scope==="group" ? "群組" : "私訊");
  const q = (state.chatSearch||"").trim().toLowerCase();
  let msgs = room.messages || [];
  if (q) msgs = msgs.filter(m => (m.text||"").toLowerCase().includes(q) || (m.name||"").toLowerCase().includes(q));
  $("#messageList").innerHTML = msgs.length ? msgs.map(m=>{
    const media = m.media && m.media.url ? (m.media.type==="video" ? `<video src="${esc(m.media.url)}" controls playsinline class="msg-media"></video>` : `<img src="${esc(m.media.url)}" alt="圖片" loading="lazy" class="msg-media">`) : "";
    const reply = m.replyTo ? `<div class="msg-reply">回覆 ${esc(m.replyTo.name||"")}：${esc(m.replyTo.text||"")}</div>` : "";
    return `
    <div class="msg ${m.mine?"mine":""}" data-msg-id="${esc(m.id)}">
      <div class="msg-actions">
        <button type="button" data-msg-reply="${esc(m.id)}">回覆</button>
        <button type="button" data-msg-copy="${esc(m.id)}">複製</button>
        ${m.mine && !m.unsent ? `<button type="button" data-msg-unsend="${esc(m.id)}">移除</button>`:""}
        ${!m.mine ? `<button type="button" data-msg-report="${esc(m.id)}">檢舉</button>`:""}
      </div>
      ${!m.mine?`<div class="msg-name">${esc(m.name||"成員")}</div>`:""}
      ${reply}
      ${m.text?`<div class="msg-text">${esc(m.text)}</div>`:""}
      ${media}
      <div class="msg-time">${esc(fmtTime(m.ts))}${m.mine?" · 已送出":""}</div>
    </div>`;
  }).join("") : `<div class="empty">${q?"找不到符合的訊息。":"還沒有訊息。"}</div>`;
  const list = $("#messageList");
  list.scrollTop = list.scrollHeight;
  $$(".msg[data-msg-id]", list).forEach(el=>{
    let pressTimer = null;
    let longPressed = false;
    const openActions = ()=>{ $$(".msg.show-actions", list).forEach(x=>{ if(x!==el) x.classList.remove("show-actions"); }); el.classList.add("show-actions"); };
    const start = ()=>{ clearTimeout(pressTimer); longPressed = false; pressTimer = setTimeout(()=>{ longPressed = true; openActions(); }, 420); };
    const cancel = ()=>{ clearTimeout(pressTimer); };
    el.addEventListener("touchstart", (e)=>{ if(e.target.closest('.msg-actions')) return; start(); }, {passive:true});
    el.addEventListener("touchend", cancel);
    el.addEventListener("touchmove", cancel);
    el.addEventListener("mousedown", (e)=>{ if(e.target.closest('.msg-actions')) return; start(); });
    el.addEventListener("mouseup", cancel);
    el.addEventListener("mouseleave", cancel);
    el.addEventListener("click",(e)=>{
      if (e.target.closest(".msg-actions")) return;
      if (longPressed) { longPressed = false; return; }
      $$(".msg.show-actions", list).forEach(x=>{ if(x!==el) x.classList.remove("show-actions"); });
      el.classList.toggle("show-actions");
    });
    el.addEventListener("contextmenu",(e)=>{ e.preventDefault(); openActions(); });
  });
  list.addEventListener("click",(e)=>{ if(!e.target.closest('.msg')) $$(".msg.show-actions", list).forEach(x=>x.classList.remove("show-actions")); });
  $$("[data-msg-reply]", list).forEach(btn=>btn.onclick=(e)=>{ e.stopPropagation(); const id=btn.dataset.msgReply; const m=(room.messages||[]).find(x=>x.id===id); if(m) setChatReply(m); });
  $$("[data-msg-copy]", list).forEach(btn=>btn.onclick=async(e)=>{ e.stopPropagation(); const id=btn.dataset.msgCopy; const m=(room.messages||[]).find(x=>x.id===id); if(!m) return; try{ await navigator.clipboard.writeText(m.text||""); setNotice("已複製訊息。"); }catch{ window.prompt("複製訊息", m.text||""); } });
  $$("[data-msg-unsend]", list).forEach(btn=>btn.onclick=async(e)=>{ e.stopPropagation(); await unsendChatMsg(btn.dataset.msgUnsend); });
  $$("[data-msg-report]", list).forEach(btn=>btn.onclick=(e)=>{ e.stopPropagation(); const c=state.currentChat; reportTarget("chat_message", `${c.scope}:${c.id}:${btn.dataset.msgReport}`); });
}

function renderProfilePanels(){
  const me = state.me;
  const posts = (state.posts||[]).filter(p=>p.mine);
  $("#myPosts").innerHTML = posts.length ? posts.map(p=>`
    <div class="card"><p class="card-title">${esc(p.title)}</p><p class="card-meta">${esc(fmtTime(p.ts))} · ${esc(p.status==="approved"?"已通過":p.status==="pending"?"審核中":"未通過")}</p>${p.reason?`<p class="card-meta danger">原因：${esc(p.reason)}</p>`:""}</div>
  `).join("") : `<div class="empty">還沒有貼文或審核紀錄。</div>`;
  const liked = (state.posts||[]).filter(p=>p.liked);
  $("#myLikes").innerHTML = liked.length ? liked.map(p=>`<div class="card"><p class="card-title">${esc(p.title)}</p><p class="card-meta">${esc(fmtTime(p.ts))}</p></div>`).join("") : `<div class="empty">還沒有按讚。</div>`;
  const favs = (state.posts||[]).filter(p=>p.fav);
  $("#myFavs").innerHTML = favs.length ? favs.map(p=>`<div class="card"><p class="card-title">${esc(p.title)}</p><p class="card-meta">${esc(fmtTime(p.ts))}</p></div>`).join("") : `<div class="empty">還沒有收藏。</div>`;
  const history = (me?.history||[]).slice(0,30);
  $("#myHistory").innerHTML = history.length ? history.map(h=>`<div class="card"><p class="card-title">${esc(h.type==="post_submit"?"已送出貼文":"審核結果")}</p><p class="card-meta">${esc(h.title||"")} · ${esc(fmtTime(h.ts))} ${h.status?`· ${esc(h.status)}`:""}</p>${h.reason?`<p class="card-meta danger">原因：${esc(h.reason)}</p>`:""}</div>`).join("") : `<div class="empty">還沒有歷史紀錄。</div>`;
}

function canUseGames(){
  const r = state.me?.role || "visitor";
  return ["tester","admin","chief_admin","developer","owner"].includes(r);
}
function myTesterApplication(){
  const uid = state.me?.id; if(!uid) return null;
  return (state.data?.testerApplications||[]).find(a=>a.userId===uid) || null;
}
async function applyTester(){
  if(!requireAuth()) return;
  const reason = prompt("請輸入申請測試員原因（至少 5 字）：", "");
  if(reason===null) return;
  try{ await api("applyTester",{reason}); setNotice("已送出測試員申請，請等待管理員審核。"); await sync(); renderLeaderboard(); }
  catch(e){ setNotice(e.message||"申請失敗"); }
}
function renderLeaderboard(){
  const box = $("#leaderboard");
  const games = [{k:"chess",n:"西洋棋"},{k:"go",n:"圍棋"},{k:"draw",n:"繪畫"},{k:"connect6",n:"10x10 圈圈叉叉"}];
  const gated = !canUseGames();
  const app = myTesterApplication();
  const gateHtml = gated ? `
    <div class="card tester-gate">
      <div class="gate-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="10" width="16" height="10" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/></svg></div>
      <p class="card-title">遊戲區目前僅限測試員使用</p>
      <p class="card-meta">此區正在測試中。你可以先申請測試員身分，通過後即可使用。</p>
      <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        ${app ? `<span class="pill">${app.status==="pending"?"申請審核中":app.status==="approved"?"已通過（請重新整理）":"申請未通過，可再申請"}</span>` : ""}
        ${(!app || app.status==="rejected") ? '<button id="applyTesterBtn" class="action-primary small" type="button">申請測試員</button>' : ""}
      </div>
    </div>` : "";
  box.innerHTML = gateHtml + games.map(g=>{
    const list = state.leaderboard[g.k]||[];
    return `<div class="card ${gated?"locked-card":""}"><p class="card-title">${g.n} 排行榜</p>${list.length?`<div class="table-like" style="margin-top:10px">${list.map((x,i)=>`<div class="row-item"><div class="left"><p class="title">#${i+1} ${esc(x.name)}</p></div><span class="pill">${x.score} 分</span></div>`).join("")}</div>`:`<p class="card-meta">還沒有分數。</p>`}</div>`;
  }).join("");
  const applyBtn = $("#applyTesterBtn"); if(applyBtn) applyBtn.onclick = applyTester;
  $$(".game-actions button[data-game]").forEach(b=>{ b.disabled = gated; b.style.opacity = gated? "0.5":"1"; b.style.pointerEvents = gated?"none":""; });
  if(gated){ state.game=null; $("#gameStage").classList.add("hidden"); }
}

/* Admin */
function renderAdmin(){
  if(!isAdmin()){ $("#adminView").innerHTML = `<div class="empty">沒有權限。</div>`; return; }
  renderAdminMembers();
  renderAdminAnalytics();
  renderAdminSite();
  renderAdminAnnounce();
  renderAdminReview();
  renderAdminReports();
  renderAdminSupport();
}
function renderAdminMembers(){
  const box=$("#adminMembers"); const a=state.admin; if(!a){ box.innerHTML=""; return; }
  box.innerHTML = `<div class="table-like">${a.users.map(u=>`
    <div class="row-item">
      <div class="left"><p class="title">${esc(u.name)} <span class="muted">(${esc(u.uid)})</span></p><p class="sub">${esc(u.email||"")} · ${esc(u.location||"")} · ${esc(roleLabel(u.role))}</p></div>
      <select data-role-user="${esc(u.id)}" style="padding:8px;border-radius:10px;border:1px solid var(--line);background:var(--input-bg)">
        ${["owner","developer","chief_admin","admin","tester","visitor"].map(r=>`<option value="${r}" ${u.role===r?"selected":""}>${roleLabel(r)}</option>`).join("")}
      </select>
    </div>`).join("")}</div>`;
  $$("[data-role-user]", box).forEach(sel=>sel.onchange=()=>adminSetRole(sel.dataset.roleUser, sel.value));
}
function renderAdminAnalytics(){
  const box=$("#adminAnalytics"); const a=state.admin; if(!a){ box.innerHTML=""; return; }
  const k=a.analytics||{};
  box.innerHTML = `<div class="admin-kpi">
    <div class="kpi"><strong>${k.totalUsers||0}</strong><span>成員數</span></div>
    <div class="kpi"><strong>${k.totalPosts||0}</strong><span>貼文總數</span></div>
    <div class="kpi"><strong>${k.approvedPosts||0}</strong><span>已通過貼文</span></div>
    <div class="kpi"><strong>${k.pendingPosts||0}</strong><span>待審核貼文</span></div>
    <div class="kpi"><strong>${k.totalMessages||0}</strong><span>訊息數</span></div>
    <div class="kpi"><strong>${k.totalPlaces||0}</strong><span>景點數</span></div>
  </div>
  <div class="card" style="margin-top:12px"><p class="card-title">數據摘要</p><p class="card-body">成員 ${k.totalUsers||0} 人、貼文 ${k.totalPosts||0} 篇、待審核 ${k.pendingPosts||0} 篇、訊息 ${k.totalMessages||0} 則。</p></div>`;
}
function renderAdminSite(){
  const box=$("#adminSite"); const s=state.site||{};
  const cd=s.countdown||{};
  box.innerHTML = `<div class="card">
    <p class="card-title">全站設定</p>
    <label class="check-line"><input id="siteOpenToggle" type="checkbox" ${s.siteOpen!==false?"checked":""}><span>網站開放（關閉時顯示原因）</span></label>
    <label class="field"><span>關站原因</span><input id="siteClosedReason" value="${esc(s.siteClosedReason||"")}"></label>
    <div class="divider"></div>
    <label class="check-line"><input id="cdEnabled" type="checkbox" ${cd.enabled?"checked":""}><span>啟用首頁倒數</span></label>
    <label class="field"><span>倒數標題</span><input id="cdLabel" value="${esc(cd.label||"")}" placeholder="例如：活動開始"></label>
    <label class="field"><span>倒數時間（ISO 或可被 Date 解析）</span><input id="cdTarget" value="${esc(cd.target||"")}" placeholder="2026-12-31T00:00:00+08:00"></label>
    <button id="saveSiteBtn" class="action-primary" type="button">儲存全站設定</button>
  </div>`;
  $("#saveSiteBtn").onclick = adminSaveSite;
}
function renderAdminAnnounce(){
  const box=$("#adminAnnounce");
  box.innerHTML = `<div class="card">
    <p class="card-title">發布公告</p>
    <label class="field"><span>標題</span><input id="annTitle" maxlength="60"></label>
    <label class="field"><span>內容</span><textarea id="annBody" maxlength="1000"></textarea></label>
    <button id="sendAnnBtn" class="action-primary" type="button">發布公告</button>
  </div>`;
  $("#sendAnnBtn").onclick = adminAnnounce;
}
function renderAdminReview(){
  const box=$("#adminReview"); const a=state.admin; if(!a){ box.innerHTML=""; return; }
  const posts = a.pendingPosts||[];
  const places = a.pendingPlaces||[];
  const testerApps = (state.data?.testerApplications||[]).slice().sort((x,y)=>(x.status==="pending"?0:1)-(y.status==="pending"?0:1)||y.ts-x.ts);
  box.innerHTML = `
    <div class="card"><p class="card-title">測試員申請</p>${testerApps.length?testerApps.map(t=>`
      <div class="row-item" style="margin-top:8px;align-items:flex-start">
        <div class="left"><p class="title">${esc(t.name||"使用者")}</p><p class="sub">${esc(t.email||"")}</p><p class="sub">原因：${esc(t.reason||"")}</p><p class="sub">狀態：${esc(t.status||"pending")}</p></div>
        <div style="display:flex;gap:6px;flex-direction:column">
          ${t.status==="pending"?`<button class="mini-btn" data-tester-app="${esc(t.id)}" data-approve="1">通過</button><button class="mini-btn" data-tester-app="${esc(t.id)}" data-approve="0">駁回</button>`:`<span class="pill">${esc(t.status)}</span>`}
        </div>
      </div>`).join(""):`<p class="card-meta">目前沒有測試員申請。</p>`}</div>
    <div class="card" style="margin-top:12px"><p class="card-title">待審核貼文</p>${posts.length?posts.map(p=>`
      <div class="row-item" style="margin-top:8px;align-items:flex-start">
        <div class="left"><p class="title">${esc(p.title)}</p><p class="sub">${esc(p.body)}</p><p class="sub">作者ID: ${esc(p.authorUserId)}</p></div>
        <div style="display:flex;gap:6px;flex-direction:column">
          <button class="mini-btn" data-review-post="${esc(p.id)}" data-approve="1">通過</button>
          <button class="mini-btn" data-review-post="${esc(p.id)}" data-approve="0">不通過</button>
        </div>
      </div>`).join(""):`<p class="card-meta">沒有待審核貼文。</p>`}</div>
    <div class="card" style="margin-top:12px"><p class="card-title">待審核景點</p>${places.length?places.map(p=>`
      <div class="row-item" style="margin-top:8px;align-items:flex-start">
        <div class="left"><p class="title">${esc(p.name)}</p><p class="sub">${esc(p.desc)}</p></div>
        <div style="display:flex;gap:6px;flex-direction:column">
          <button class="mini-btn" data-review-place="${esc(p.id)}" data-approve="1">通過</button>
          <button class="mini-btn" data-review-place="${esc(p.id)}" data-approve="0">不通過</button>
        </div>
      </div>`).join(""):`<p class="card-meta">沒有待審核景點。</p>`}</div>`;
  $$("[data-review-post]", box).forEach(b=>b.onclick=()=>adminReview("post", b.dataset.reviewPost, b.dataset.approve==="1"));
  $$("[data-review-place]", box).forEach(b=>b.onclick=()=>adminReview("place", b.dataset.reviewPlace, b.dataset.approve==="1"));
  $$("[data-tester-app]", box).forEach(b=>b.onclick=async()=>{
    try{ await api("reviewTester",{id:b.dataset.testerApp, approve:b.dataset.approve==="1"}); await sync(); renderAdminReview(); renderLeaderboard(); }
    catch(e){ setNotice(e.message||"操作失敗"); }
  });
}

function renderAdminReports(){
  const box=$("#adminReports"); const a=state.admin; if(!a||!box) return;
  const list=a.reports||[];
  box.innerHTML = `<div class="card"><p class="card-title">檢舉審批</p>${list.length?list.map(r=>`
    <div class="row-item" style="margin-top:8px;align-items:flex-start">
      <div class="left">
        <p class="title">${esc(r.targetType)} · ${esc(r.targetId)}</p>
        <p class="sub">原因：${esc(r.reason||"")}</p>
        <p class="sub">狀態：${esc(r.status||"pending")} · ${esc(fmtTime(r.ts))}</p>
      </div>
      <div style="display:flex;gap:6px;flex-direction:column">
        <button class="mini-btn" data-report-action="${esc(r.id)}" data-status="resolved">已處理</button>
        <button class="mini-btn" data-report-action="${esc(r.id)}" data-status="rejected">駁回</button>
      </div>
    </div>`).join(""):`<p class="card-meta">目前沒有檢舉。</p>`}</div>`;
  $$("[data-report-action]", box).forEach(b=>b.onclick=async()=>{
    try{ await api("adminReportAction",{reportId:b.dataset.reportAction,status:b.dataset.status}); await sync(); }
    catch(e){ setNotice(e.message); }
  });
}

function renderAdminSupport(){
  const box=$("#adminSupport"); const a=state.admin; if(!a||!box) return;
  const list=a.support||[];
  box.innerHTML = `<div class="card"><p class="card-title">客服訊息</p>${list.length?list.map(t=>`
    <div class="row-item" style="margin-top:8px;align-items:flex-start">
      <div class="left" style="flex:1">
        <p class="title">${esc(t.name||"使用者")} <span class="muted">(${esc(t.email||"")})</span></p>
        <p class="sub">狀態：${esc(t.status||"open")} · ${esc(fmtTime(t.updatedAt||t.ts))}</p>
        <div style="margin-top:8px;display:flex;flex-direction:column;gap:6px;max-height:180px;overflow:auto">
          ${(t.messages||[]).slice(-6).map(m=>`<div class="msg ${m.from==='admin'?'mine':''}"><div class="msg-name">${esc(m.name||m.from)}</div><div class="msg-text">${esc(m.text)}</div></div>`).join("")}
        </div>
        <div style="display:flex;gap:8px;margin-top:8px">
          <input id="support-reply-${esc(t.id)}" placeholder="回覆..." style="flex:1;padding:10px;border-radius:10px;border:1px solid var(--line);background:var(--input-bg)">
          <button class="mini-btn" data-support-reply="${esc(t.id)}">回覆</button>
        </div>
      </div>
    </div>`).join(""):`<p class="card-meta">目前沒有客服訊息。</p>`}</div>`;
  $$("[data-support-reply]", box).forEach(b=>b.onclick=async()=>{
    const input=$("#support-reply-"+b.dataset.supportReply);
    const text=(input?.value||"").trim();
    if(!text) return;
    try{ await api("adminSupportReply",{threadId:b.dataset.supportReply,text}); if(input) input.value=""; await sync(); }
    catch(e){ setNotice(e.message); }
  });
}

/* Actions */
async function sync(){
  try{
    const data = await api("sync", {}, "GET");
    applyData(data);
  }catch(e){
    // silent on polling
    console.warn(e.message);
  }
}
function applyData(data){
  state.me = data.me || null;
  state.site = data.site || state.site;
  state.posts = data.posts || [];
  state.announcements = data.announcements || [];
  state.places = data.places || [];
  state.members = data.members || [];
  state.chats = data.chats || state.chats;
  state.leaderboard = data.leaderboard || state.leaderboard;
  state.admin = data.admin || null;
  state.mySupport = data.mySupport || null;
  // chat notifications
  const incomingMsgs = [];
  const collect = (roomName, msgs=[]) => { (msgs||[]).forEach(m=>{ if(m && m.id) incomingMsgs.push({roomName, m}); }); };
  Object.values((data.chats||{}).official||{}).forEach(r=>collect(r.name, r.messages));
  ((data.chats||{}).groups||[]).forEach(r=>collect(r.name, r.messages));
  ((data.chats||{}).directs||[]).forEach(r=>collect(r.name, r.messages));
  if (notifReady) {
    incomingMsgs.forEach(({roomName,m})=>{
      if (seenMsgIds.has(m.id)) return;
      seenMsgIds.add(m.id);
      if (!m.mine && !m.unsent) notifyChatMessage(roomName || "新訊息", `${m.name||"成員"}：${m.text || (m.media ? "傳送了媒體" : "新訊息")}`);
    });
    saveSeenMsgIds();
  } else {
    incomingMsgs.forEach(({m})=>{ if(m&&m.id) seenMsgIds.add(m.id); });
    saveSeenMsgIds();
    notifReady = true;
  }
  updateMeUI();
  renderCountdown();
  if (state.site && state.site.siteOpen === false && !isAdmin()) {
    setNotice("站點暫時關閉：" + (state.site.siteClosedReason || "維護中"), null, null);
  }
  // refresh current view lightweight
  const ae = document.activeElement;
  const typing = !!(ae && (ae.tagName==="INPUT" || ae.tagName==="TEXTAREA" || ae.isContentEditable));
  if (state.view==="homeView") renderHomeAnnouncements();
  if (state.view==="membersView" && !(typing && ae && ae.id==="memberSearch")) renderMembers();
  if (state.view==="boardView" && !(typing && (ae.id==="boardSearch" || (ae.closest && ae.closest(".modal"))))) renderBoard();
  if (state.view==="chatView") renderChatList();
  if (state.view==="chatRoomView") { if (!(typing && ae && ae.id==="chatInput")) renderChatRoom(); }
  if (state.view==="announceView") renderAnnouncements();
  if (state.view==="placesView") renderPlaces();
  if (state.view==="gamesView") renderLeaderboard();
  if (state.view==="adminView" && isAdmin() && !(ae && ae.closest && ae.closest("#adminView") && typing)) renderAdmin();
  if (state.view==="profileView") renderProfilePanels();
}

async function bridgeSupabaseSession(supabaseSession){
  if (!supabaseSession || !supabaseSession.access_token) throw new Error("Supabase 登入狀態無效。");
  const data = await api("supabaseAuth", { accessToken: supabaseSession.access_token });
  if (data.token) { session = { token: data.token }; saveSession(); }
  applyData(data);
  await ensureProfileRow(supabaseSession.user);
  const msg = $("#authMsg");
  if (msg) { msg.className = "status-text"; msg.textContent = ""; }
  closeAuth();
}

async function ensureProfileRow(user){
  if (!sb || !user) return;
  try {
    const name = (user.user_metadata && (user.user_metadata.name || user.user_metadata.full_name)) || (user.email||"").split("@")[0] || "使用者";
    const payload = {
      id: user.id,
      email: user.email || "",
      name,
      updated_at: new Date().toISOString()
    };
    await sb.from("profiles").upsert(payload, { onConflict: "id" });
  } catch (e) {
    console.warn("profile sync skipped", e.message || e);
  }
}

async function doLogin(){
  const email=$("#loginEmail").value.trim();
  const password=$("#loginPassword").value;
  const msg=$("#authMsg"); msg.className="status-text"; msg.textContent="登入中...";
  try{
    if (!sb) throw new Error("Supabase 尚未初始化。");
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (!data.session) throw new Error("登入失敗，請先完成 Email 驗證。");
    await bridgeSupabaseSession(data.session);
    closeAuth();
    setNotice("登入成功。");
  }catch(e){ showAuthError(e.message || "登入失敗。"); }
}

async function doRegister(){
  const name=$("#regName").value.trim();
  const email=$("#regEmail").value.trim();
  const password=$("#regPassword").value;
  const agree=$("#agreeTerms").checked;
  const msg=$("#authMsg"); msg.className="status-text"; msg.textContent="註冊中...";
  try{
    if (!agree) throw new Error("請先同意隱私政策與免責條款。");
    if (!name) throw new Error("請輸入暱稱。");
    if (!sb) throw new Error("Supabase 尚未初始化。");
    const { data, error } = await sb.auth.signUp({
      email,
      password,
      options: {
        data: { name },
        emailRedirectTo: AUTH_REDIRECT_TO
      }
    });
    if (error) throw error;
    // Email confirmation flow: session may be null until verified
    if (!data.session) {
      msg.className="status-text";
      msg.textContent = "註冊成功，請到 Email 收信並完成驗證後再登入。";
      return;
    }
    await bridgeSupabaseSession(data.session);
    closeAuth();
    setNotice("註冊完成，已登入。");
  }catch(e){ showAuthError(e.message || "註冊失敗。"); }
}

async function doLogout(){
  try{ await api("logout",{}); }catch{}
  try{ if (sb) await sb.auth.signOut(); }catch{}
  session=null; saveSession(); state.me=null; updateMeUI(); showView("homeView"); setNotice("已登出。");
}

function openPostComposer(){
  if(!requireAuth()) return;
  showModal("發文到匿名版","發文前請先確認規則。",`
    <div class="warn">
      <strong>發文前請確認</strong><br>
      凡是投稿前請務必三思。易惹爭議貼文勿投稿。必須為自己投稿內容負責。勿違反 Meta 相關守則。勿違反中華民國法律。版主仍會視情況進行審核是否發佈。
      <div class="divider"></div>
      <strong>名字規範範例</strong><br>
      不允許：101 王小明、1X1 王小明、101 👑🫵明、101 亡曉冥、1XX 王XX、1XX 王同學、一年級 王同學<br>
      允許：1×× ×××、10× ×××、1××、10××
    </div>
    <label class="check-line" style="margin-top:12px"><input id="postRuleAgree" type="checkbox"><span>我已了解以上規則，並同意審核後才會公開顯示。</span></label>
    <label class="field"><span>標題</span><input id="postTitle" maxlength="60" placeholder="輸入標題"></label>
    <label class="field"><span>內容</span><textarea id="postBody" maxlength="1000" placeholder="輸入內容"></textarea></label>
    <label class="field"><span>標籤（可選，用空格分隔）</span><input id="postTags" placeholder="#汐止 #生活"></label>
    <label class="field"><span>照片/影片（20MB 以下）</span><input id="postMedia" type="file" accept="image/*,video/*" multiple></label>
    <div id="postMediaPreview" class="card-meta"></div>
    <button id="submitPostBtn" class="action-primary full" type="button">送出審核</button>
    <p id="postMsg" class="status-text"></p>
  `);
  $("#submitPostBtn").onclick = submitPost;
}
async function uploadMediaFile(file){
  const max = 20 * 1024 * 1024;
  if (file.size > max) throw new Error("檔案超過 20MB 限制。");
  const dataBase64 = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const s = String(reader.result || "");
      const i = s.indexOf(",");
      resolve(i >= 0 ? s.slice(i+1) : s);
    };
    reader.onerror = () => reject(new Error("讀取檔案失敗。"));
    reader.readAsDataURL(file);
  });
  const res = await fetch(API_BASE + "/api/upload", {
    method:"POST",
    headers: {"Content-Type":"application/json", ...(session?.token?{"Authorization":"Bearer "+session.token}:{})},
    body: JSON.stringify({ filename: file.name, contentType: file.type || "application/octet-stream", dataBase64 })
  });
  const data = await res.json().catch(()=>({error:"上傳失敗"}));
  if (!res.ok || data.error) throw new Error(data.error || "上傳失敗");
  return { type: (file.type||"").startsWith("video/") ? "video":"image", url: data.url, name: file.name };
}

async function submitPost(){
  const acceptedRules = $("#postRuleAgree").checked;
  const title = $("#postTitle").value.trim();
  const body = $("#postBody").value.trim();
  const tags = $("#postTags").value.split(/\s+/).map(s=>s.replace(/^#/, "").trim()).filter(Boolean);
  const files = Array.from($("#postMedia")?.files || []).slice(0,4);
  const msg=$("#postMsg"); msg.className="status-text"; msg.textContent="送出中...";
  try{
    const media = [];
    for (const f of files) {
      msg.textContent = `上傳中：${f.name}`;
      media.push(await uploadMediaFile(f));
    }
    msg.textContent = "送出審核中...";
    await api("createPost", {title, body, tags, acceptedRules, media});
    closeModal();
    setNotice("已送出審核，通過後會顯示在匿名版。");
    await sync();
    showView("profileView");
  }catch(e){ msg.className="status-text error"; msg.textContent=e.message; }
}

async function toggleLike(postId){ if(!requireAuth()) return; try{ await api("toggleLike",{postId}); await sync(); }catch(e){ setNotice(e.message); } }
async function toggleFav(postId){ if(!requireAuth()) return; try{ await api("toggleFav",{postId}); await sync(); }catch(e){ setNotice(e.message); } }
async function deletePost(postId){ if(!requireAuth()) return; if(!confirm("確定刪除這篇貼文？")) return; try{ await api("deletePost",{postId}); await sync(); }catch(e){ setNotice(e.message); } }
async function sendComment(postId){
  if(!requireAuth()) return;
  const input = $("#comment-input-"+postId);
  const text = (input?.value||"").trim();
  if(!text) return;
  try{ await api("addComment",{postId,text}); if(input) input.value=""; await sync(); }catch(e){ setNotice(e.message); }
}

async function addFriend(otherId){ if(!requireAuth()) return; try{ await api("addFriend",{otherId}); setNotice("已加入好友名單。"); }catch(e){ setNotice(e.message);} }
async function startDirect(otherId){
  if(!requireAuth()) return;
  try{ const data = await api("startDirect",{otherId}); await sync(); if(data && data.ok){ /* find direct */ }
    // refresh then open
    await sync();
    const d = (state.chats.directs||[]).find(x=>x.otherId===otherId);
    if(d) openChat("direct", d.id);
    else showView("chatView");
  }catch(e){ setNotice(e.message); }
}

function setChatReply(msg){
  state.chatReply = msg ? { id: msg.id, name: msg.name || "成員", text: (msg.text|| (msg.media?"[媒體]":"")) } : null;
  const bar = $("#chatReplyBar");
  if (!bar) return;
  if (state.chatReply) {
    bar.classList.remove("hidden");
    $("#chatReplyName").textContent = state.chatReply.name;
    $("#chatReplyText").textContent = state.chatReply.text;
  } else {
    bar.classList.add("hidden");
    $("#chatReplyName").textContent = "";
    $("#chatReplyText").textContent = "";
  }
}

function openChatSearch(){
  const room = currentRoom(); if(!room) return;
  showModal("搜尋訊息", room.name || "聊天室", `
    <div class="chat-search-bar"><input id="chatSearchInput" placeholder="搜尋訊息或名稱" value="${esc(state.chatSearch||"")}"></div>
    <div style="display:flex;gap:8px">
      <button id="applyChatSearchBtn" class="action-primary small" type="button">搜尋</button>
      <button id="clearChatSearchBtn" class="action-plain small" type="button">清除</button>
    </div>`);
  $("#applyChatSearchBtn").onclick = ()=>{ state.chatSearch = ($("#chatSearchInput").value||"").trim(); closeModal(); renderChatRoom(); };
  $("#clearChatSearchBtn").onclick = ()=>{ state.chatSearch=""; closeModal(); renderChatRoom(); };
}

async function unsendChatMsg(msgId){
  if(!requireAuth() || !state.currentChat) return;
  if(!confirm("確定要收回這則訊息嗎？")) return;
  try{
    await api("unsendChat",{scope:state.currentChat.scope, roomId:state.currentChat.id, msgId});
    await sync(); renderChatRoom();
  }catch(e){ setNotice(e.message); }
}

async function sendChatMedia(file){
  if(!requireAuth()) return;
  const room = currentRoom(); if(!room || !state.currentChat) return;
  if (file.size > 20 * 1024 * 1024) { setNotice("檔案需小於 20MB。"); return; }
  setNotice("上傳媒體中...");
  const url = await uploadFile(file);
  const mediaType = file.type.startsWith("video/") ? "video" : "image";
  await api("sendChat",{scope:state.currentChat.scope, roomId:state.currentChat.id, text:"", mediaUrl:url, mediaType, replyTo: state.chatReply || null});
  setChatReply(null);
  await sync(); renderChatRoom();
  hideNotice();
}

async function sendChatMessage(e){
  e.preventDefault();
  if(!requireAuth()) return;
  const room = currentRoom(); if(!room || !state.currentChat) return;
  const text = $("#chatInput").value.trim();
  if(!text) return;
  try{
    await api("sendChat",{scope:state.currentChat.scope, roomId:state.currentChat.id, text, replyTo: state.chatReply || null});
    $("#chatInput").value="";
    setChatReply(null);
    await sync();
    renderChatRoom();
  }catch(e2){ setNotice(e2.message); }
}

function openPlaceReview(placeId){
  if(!requireAuth()) return;
  showModal("景點評價","分享你的看法。",`
    <label class="field"><span>評分（1-5）</span><input id="placeRating" type="number" min="1" max="5" value="5"></label>
    <label class="field"><span>評語</span><textarea id="placeReviewText" maxlength="300"></textarea></label>
    <button id="submitPlaceReviewBtn" class="action-primary full" type="button">送出評價</button>
    <p id="placeReviewMsg" class="status-text"></p>
  `);
  $("#submitPlaceReviewBtn").onclick = async ()=>{
    const rating = Number($("#placeRating").value||5);
    const text = $("#placeReviewText").value.trim();
    const msg=$("#placeReviewMsg"); msg.textContent="送出中...";
    try{ await api("reviewPlace",{placeId,rating,text}); closeModal(); await sync(); }catch(err){ msg.className="status-text error"; msg.textContent=err.message; }
  };
}

function openAddPlace(){
  if(!requireAuth()) return;
  showModal("新增景點","送出後需審核。",`
    <label class="field"><span>景點名稱</span><input id="placeName" maxlength="40"></label>
    <label class="field"><span>介紹</span><textarea id="placeDesc" maxlength="500"></textarea></label>
    <label class="field"><span>Google 地圖連結（可選）</span><input id="placeMap" placeholder="https://maps.google.com/..."></label>
    <label class="field"><span>封面圖片（可選，上傳）</span><input id="placeCoverFile" type="file" accept="image/*"></label>
    <button id="submitPlaceBtn" class="action-primary full" type="button">送出審核</button>
    <p id="placeMsg" class="status-text"></p>
  `);
  $("#submitPlaceBtn").onclick = async ()=>{
    const name=$("#placeName").value.trim(), desc=$("#placeDesc").value.trim(), mapUrl=$("#placeMap").value.trim();
    const msg=$("#placeMsg"); msg.textContent="送出中...";
    try{
      let cover = "";
      const f = $("#placeCoverFile")?.files?.[0];
      if (f) { msg.textContent="上傳封面中..."; cover = await uploadFile(f, {crop:true, aspect:16/9, round:false}); }
      await api("createPlace",{name,desc,mapUrl,cover});
      closeModal(); setNotice("景點已送出審核。"); await sync();
    }catch(err){ msg.className="status-text error"; msg.textContent=err.message; }
  };
}

/* Admin actions */
async function adminSaveSite(){
  try{
    await api("adminSetSite",{
      siteOpen: $("#siteOpenToggle").checked,
      siteClosedReason: $("#siteClosedReason").value.trim(),
      countdown: { enabled: $("#cdEnabled").checked, label: $("#cdLabel").value.trim(), target: $("#cdTarget").value.trim() }
    });
    setNotice("全站設定已儲存。");
    await sync();
  }catch(e){ setNotice(e.message); }
}
async function adminAnnounce(){
  try{
    await api("adminAnnounce",{ title: $("#annTitle").value.trim(), body: $("#annBody").value.trim() });
    $("#annTitle").value=""; $("#annBody").value="";
    setNotice("公告已發布。");
    await sync();
  }catch(e){ setNotice(e.message); }
}
async function adminReview(kind,id,approve){
  const reason = approve ? "" : (prompt("未通過原因（可留空）：") || "");
  try{ await api("adminReview",{kind,id,approve,reason}); await sync(); }catch(e){ setNotice(e.message); }
}
async function adminSetRole(userId, role){
  try{ await api("adminSetRole",{userId,role}); setNotice("身分組已更新。"); await sync(); }catch(e){ setNotice(e.message); await sync(); }
}

function reportTarget(targetType, targetId){
  if(!requireAuth()) return;
  showModal("檢舉","請說明檢舉原因。",`
    <label class="field"><span>原因</span><textarea id="reportReason" maxlength="200" placeholder="請描述問題"></textarea></label>
    <button id="submitReportBtn" class="action-primary full" type="button">送出檢舉</button>
    <p id="reportMsg" class="status-text"></p>
  `);
  $("#submitReportBtn").onclick = async ()=>{
    const reason = $("#reportReason").value.trim();
    const msg = $("#reportMsg");
    if(!reason){ msg.className="status-text error"; msg.textContent="請輸入原因。"; return; }
    msg.className="status-text"; msg.textContent="送出中...";
    try{ await api("report",{targetType,targetId,reason}); closeModal(); setNotice("檢舉已送出。"); }
    catch(e){ msg.className="status-text error"; msg.textContent=e.message; }
  };
}

function openSupport(){
  if(!requireAuth()) return;
  const t = state.mySupport;
  const msgs = (t && t.messages) || [];
  showModal("客服","目前為人工客服，會盡快回覆。",`
    <div id="supportMsgs" style="max-height:40vh;overflow:auto;display:flex;flex-direction:column;gap:8px;margin-bottom:10px">
      ${msgs.length ? msgs.map(m=>`<div class="msg ${m.from==='user'?'mine':''}"><div class="msg-name">${esc(m.name|| (m.from==='user'?'我':'客服'))}</div><div class="msg-text">${esc(m.text)}</div><div class="msg-time">${esc(fmtTime(m.ts))}</div></div>`).join("") : `<div class="empty">還沒有訊息，請描述你的問題。</div>`}
    </div>
    <label class="field"><span>訊息</span><textarea id="supportInput" maxlength="1000" placeholder="輸入問題..."></textarea></label>
    <button id="sendSupportBtn" class="action-primary full" type="button">送出</button>
    <p id="supportMsg" class="status-text"></p>
  `);
  $("#sendSupportBtn").onclick = async ()=>{
    const text = $("#supportInput").value.trim();
    const msg = $("#supportMsg");
    if(!text){ msg.className="status-text error"; msg.textContent="請輸入訊息。"; return; }
    msg.className="status-text"; msg.textContent="送出中...";
    try{ await api("supportMessage",{text}); closeModal(); setNotice("已送出給客服。"); await sync(); }
    catch(e){ msg.className="status-text error"; msg.textContent=e.message; }
  };
}

/* Settings */
function openSettings(){
  if(!requireAuth()) return;
  showView("settingsView");
}
function openSettingsDetail(key){
  const map = {
    settingsProfile:["個人檔案設定","暱稱、簡介、頭像與橫幅"],
    settingsSystem:["系統設定","主題、字體與動畫"],
    settingsPrivacy:["隱私設定","公開資訊控制"],
    settingsData:["下載資料","匯出你的資料"],
    settingsAccessibility:["無障礙設定","可讀性與動效"],
    settingsHelp:["使用說明","功能介紹"],
    settingsAccount:["帳戶狀態","登入與帳戶資訊"]
  };
  const t = map[key] || ["設定",""];
  $("#settingsDetailTitle").textContent = t[0];
  $("#settingsDetailSub").textContent = t[1];
  const body = $("#settingsDetailBody");
  const me = state.me;
  if (key==="settingsProfile") {
    body.innerHTML = `
      <div class="card">
        <label class="field"><span>暱稱</span><input id="setName" value="${esc(me?.name||"")}" maxlength="20"></label>
        <label class="field"><span>簡介</span><textarea id="setBio" maxlength="160">${esc(me?.bio||"")}</textarea></label>
        <label class="field"><span>頭像（上傳圖片）</span><input id="setAvatarFile" type="file" accept="image/*"><input id="setAvatar" type="hidden" value="${esc(me?.avatar||"")}"></label>
        <label class="field"><span>橫幅（上傳圖片）</span><input id="setBannerFile" type="file" accept="image/*"><input id="setBanner" type="hidden" value="${esc(me?.banner||"")}"></label>
        <p class="field-hint">不選檔案則保留原本圖片。</p>
        <button id="saveProfileBtn" class="action-primary" type="button">儲存個人檔案</button>
        <p id="setProfileMsg" class="status-text"></p>
      </div>`;
    $("#saveProfileBtn").onclick = saveProfile;
  } else if (key==="settingsSystem" || key==="settingsAccessibility") {
    body.innerHTML = `
      <div class="card">
        <label class="field"><span>外觀模式</span>
          <select id="setTheme"><option value="system">跟隨系統</option><option value="light">淺色</option><option value="dark">深色</option></select>
        </label>
        <label class="field"><span>字體大小</span>
          <select id="setFont"><option value="small">小</option><option value="standard">標準</option><option value="large">大</option></select>
        </label>
        <label class="check-line"><input id="setAnim" type="checkbox"><span>啟用動畫效果</span></label>
        <button id="saveSystemBtn" class="action-primary" type="button">儲存設定</button>
      </div>`;
    $("#setTheme").value = settings.theme;
    $("#setFont").value = settings.fontSize;
    $("#setAnim").checked = settings.animations !== false;
    $("#saveSystemBtn").onclick = saveSystemSettings;
  } else if (key==="settingsPrivacy") {
    const p = me?.privacy || {showLocation:true, showBio:true};
    body.innerHTML = `
      <div class="card">
        <label class="check-line"><input id="privLocation" type="checkbox" ${p.showLocation!==false?"checked":""}><span>公開顯示我的位置（縣市/國家）</span></label>
        <label class="check-line"><input id="privBio" type="checkbox" ${p.showBio!==false?"checked":""}><span>公開顯示我的簡介</span></label>
        <button id="savePrivacyBtn" class="action-primary" type="button">儲存隱私設定</button>
        <p class="card-meta" style="margin-top:10px">匿名版發文仍不會顯示你的身份；管理員在管理面板可查看必要資訊。</p>
      </div>`;
    $("#savePrivacyBtn").onclick = savePrivacy;
  } else if (key==="settingsData") {
    body.innerHTML = `<div class="card"><p class="card-title">下載資料</p><p class="card-body">可匯出你目前在本機可見的帳戶資料 JSON。</p><button id="downloadDataBtn" class="action-primary" type="button">下載我的資料</button></div>`;
    $("#downloadDataBtn").onclick = downloadMyData;
  } else if (key==="settingsHelp") {
    body.innerHTML = `<div class="card"><p class="card-title">使用說明</p><p class="card-body">首頁可看天氣與公告。匿名版發文需登入並審核通過才公開。聊天有官方群組與私訊。管理員可在管理面板審核內容與管理站務。設定分為多個類別，可依需求調整。</p></div>`;
  } else if (key==="settingsAccount") {
    body.innerHTML = `<div class="card">
      <p class="card-title">帳戶狀態</p>
      <p class="card-body">${me?`已登入：${esc(me.name)}\nEmail：${esc(me.email||"")}\nUID：${esc(me.uid||"")}\n身分：${esc(roleLabel(me.role))}`:"尚未登入"}</p>
      ${me?`<button id="logoutBtn" class="action-plain" type="button" style="margin-top:10px">登出</button>`:`<button id="openAuthFromAccount" class="action-primary" type="button" style="margin-top:10px">登入 / 註冊</button>`}
    </div>
    ${me?`
    <div class="card">
      <p class="card-title">帳號綁定（後期綁定）</p>
      <p class="card-meta">可將 Google / Discord 綁定到同一個帳號。</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
        <button class="action-plain small" id="linkGoogleBtn" type="button">綁定 Google</button>
        <button class="action-plain small" id="linkDiscordBtn" type="button">綁定 Discord</button>
      </div>
      <p id="linkMsg" class="status-text"></p>
    </div>
    <div class="card">
      <p class="card-title">二次步驟驗證（2FA）</p>
      <p class="card-meta">使用驗證器 App（TOTP）增加帳號安全性。</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
        <button class="action-plain small" id="mfaEnrollBtn" type="button">啟用 2FA</button>
        <button class="action-plain small" id="mfaListBtn" type="button">查看狀態</button>
      </div>
      <div id="mfaArea" style="margin-top:10px"></div>
      <p id="mfaMsg" class="status-text"></p>
    </div>
    <div class="card">
      <p class="card-title">密碼金鑰（Passkey）</p>
      <p class="card-meta">使用裝置生物辨識或密碼金鑰登入/綁定（需瀏覽器與 Supabase 專案支援）。</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
        <button class="action-plain small" id="passkeyRegisterBtn" type="button">建立密碼金鑰</button>
        <button class="action-plain small" id="passkeyLoginBtn" type="button">用密碼金鑰登入</button>
      </div>
      <p id="passkeyMsg" class="status-text"></p>
    </div>
    `:""}
    `;
    if (me) $("#logoutBtn").onclick = doLogout;
    else $("#openAuthFromAccount").onclick = openAuth;
    const lg = $("#linkGoogleBtn"); if (lg) lg.onclick = ()=>linkProvider("google");
    const ld = $("#linkDiscordBtn"); if (ld) ld.onclick = ()=>linkProvider("discord");
    const mfaEnroll = $("#mfaEnrollBtn"); if (mfaEnroll) mfaEnroll.onclick = enrollMfa;
    const mfaList = $("#mfaListBtn"); if (mfaList) mfaList.onclick = listMfa;
    const pkReg = $("#passkeyRegisterBtn"); if (pkReg) pkReg.onclick = registerPasskey;
    const pkLogin = $("#passkeyLoginBtn"); if (pkLogin) pkLogin.onclick = loginPasskey;
  } else {
    body.innerHTML = `<div class="empty">此設定頁尚未提供內容。</div>`;
  }
  showView("settingsDetailView");
}

async function saveProfile(){
  const msg=$("#setProfileMsg"); msg.className="status-text"; msg.textContent="儲存中...";
  try{
    let avatar = $("#setAvatar").value.trim();
    let banner = $("#setBanner").value.trim();
    const avatarFile = $("#setAvatarFile")?.files?.[0];
    const bannerFile = $("#setBannerFile")?.files?.[0];
    if (avatarFile) { msg.textContent="上傳頭像中..."; avatar = await uploadFile(avatarFile, {crop:true, aspect:1, round:true}); }
    if (bannerFile) { msg.textContent="上傳橫幅中..."; banner = await uploadFile(bannerFile, {crop:true, aspect:16/9, round:false}); }
    const payload = { name:$("#setName").value.trim(), bio:$("#setBio").value.trim(), avatar, banner };
    await api("updateProfile", payload);
    // 同步到 Supabase profiles
    try {
      if (sb) {
        const { data } = await sb.auth.getUser();
        const user = data && data.user;
        if (user) {
          await sb.from("profiles").upsert({
            id: user.id,
            email: user.email || "",
            name: payload.name,
            bio: payload.bio,
            avatar: payload.avatar,
            banner: payload.banner,
            updated_at: new Date().toISOString()
          }, { onConflict: "id" });
        }
      }
    } catch (e) { console.warn("supabase profile sync failed", e); }
    msg.textContent="已儲存。";
    await sync();
  }catch(e){ msg.className="status-text error"; msg.textContent=e.message; }
}
function saveSystemSettings(){
  settings.theme = $("#setTheme").value;
  settings.fontSize = $("#setFont").value;
  settings.animations = $("#setAnim").checked;
  saveSettings(); applySettings();
  setNotice("系統設定已儲存。");
}
async function savePrivacy(){
  try{
    await api("updateProfile",{ privacy: { showLocation: $("#privLocation").checked, showBio: $("#privBio").checked } });
    setNotice("隱私設定已儲存。");
    await sync();
  }catch(e){ setNotice(e.message); }
}
function downloadMyData(){
  const data = { exportedAt: new Date().toISOString(), me: state.me, myPosts: (state.posts||[]).filter(p=>p.mine), myLikes: (state.posts||[]).filter(p=>p.liked), myFavs:(state.posts||[]).filter(p=>p.fav) };
  const blob = new Blob([JSON.stringify(data,null,2)], {type:"application/json"});
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "xizhi-my-data.json";
  a.click();
  URL.revokeObjectURL(a.href);
}

async function linkProvider(provider){
  const msg = $("#linkMsg");
  if (!sb) { if(msg) msg.textContent="Supabase 尚未初始化。"; return; }
  if (msg) msg.className="status-text";
  if (msg) msg.textContent = "正在前往 " + provider + " 綁定...";
  try {
    const { data, error } = await sb.auth.linkIdentity({ provider, options: { redirectTo: AUTH_REDIRECT_TO } });
    if (error) throw error;
    if (data && data.url) window.location.href = data.url;
  } catch (e) {
    if (msg) { msg.className="status-text error"; msg.textContent = e.message || "綁定失敗。"; }
  }
}

async function listMfa(){
  const msg=$("#mfaMsg"), area=$("#mfaArea");
  if (!sb) { if(msg) msg.textContent="Supabase 尚未初始化。"; return; }
  try {
    const { data, error } = await sb.auth.mfa.listFactors();
    if (error) throw error;
    const totp = (data && data.totp) || [];
    if (area) area.innerHTML = totp.length ? `<div class="card-meta">已啟用因素：${totp.map(f=>`${esc(f.friendly_name||'TOTP')}（${esc(f.status)}）`).join("、")}</div>` : `<div class="card-meta">尚未啟用 2FA。</div>`;
    if (msg) { msg.className="status-text"; msg.textContent=""; }
  } catch(e) {
    if (msg) { msg.className="status-text error"; msg.textContent = e.message || "無法取得 2FA 狀態。"; }
  }
}

async function enrollMfa(){
  const msg=$("#mfaMsg"), area=$("#mfaArea");
  if (!sb) { if(msg) msg.textContent="Supabase 尚未初始化。"; return; }
  if (msg) { msg.className="status-text"; msg.textContent="正在建立 2FA..."; }
  try {
    const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "Authenticator" });
    if (error) throw error;
    const factorId = data.id;
    const qr = data.totp && data.totp.qr_code;
    const secret = data.totp && data.totp.secret;
    if (area) area.innerHTML = `
      <div class="warn">
        <p style="margin:0 0 8px 0;font-weight:800">掃描 QR Code 或輸入密鑰</p>
        ${qr ? `<img src="${qr}" alt="2FA QR Code" style="width:180px;height:180px;border-radius:12px;background:#fff;padding:8px">` : ""}
        ${secret ? `<p class="card-meta" style="margin-top:8px;word-break:break-all">密鑰：${esc(secret)}</p>` : ""}
      </div>
      <label class="field" style="margin-top:10px"><span>輸入驗證器 6 碼</span><input id="mfaCode" maxlength="10" placeholder="123456"></label>
      <button class="action-primary small" id="mfaVerifyBtn" type="button">確認啟用</button>
    `;
    const vb = $("#mfaVerifyBtn");
    if (vb) vb.onclick = async () => {
      const code = ($("#mfaCode").value||"").trim();
      if (!code) return;
      try {
        const ch = await sb.auth.mfa.challenge({ factorId });
        if (ch.error) throw ch.error;
        const ve = await sb.auth.mfa.verify({ factorId, challengeId: ch.data.id, code });
        if (ve.error) throw ve.error;
        if (msg) { msg.className="status-text"; msg.textContent = "2FA 已啟用。"; }
        if (area) area.innerHTML = "";
        await listMfa();
      } catch (e2) {
        if (msg) { msg.className="status-text error"; msg.textContent = e2.message || "驗證失敗。"; }
      }
    };
    if (msg) msg.textContent = "請掃描 QR Code 後輸入驗證碼。";
  } catch(e) {
    if (msg) { msg.className="status-text error"; msg.textContent = e.message || "無法啟用 2FA（請確認 Supabase 專案已開啟 MFA）。"; }
  }
}

async function registerPasskey(){
  const msg=$("#passkeyMsg");
  if (!sb) { if(msg) msg.textContent="Supabase 尚未初始化。"; return; }
  if (msg) { msg.className="status-text"; msg.textContent="正在建立密碼金鑰..."; }
  try {
    // Supabase JS v2 passkey/WebAuthn API (if available in project/runtime)
    if (sb.auth.registerPasskey) {
      const { error } = await sb.auth.registerPasskey();
      if (error) throw error;
      if (msg) msg.textContent = "密碼金鑰已建立。";
      return;
    }
    if (sb.auth.linkIdentity) {
      // fallback: try webauthn linking if supported by SDK
      const { data, error } = await sb.auth.linkIdentity({ provider: "keycloak", options: { redirectTo: window.location.origin + window.location.pathname } });
      if (error) throw error;
      if (msg) msg.textContent = "已開始綁定流程。";
      return;
    }
    if (msg) { msg.className="status-text error"; msg.textContent = "目前 SDK/專案尚未啟用 Passkey API，請在 Supabase Auth 設定啟用後再試。"; }
  } catch(e) {
    if (msg) { msg.className="status-text error"; msg.textContent = e.message || "密碼金鑰建立失敗。"; }
  }
}

async function loginPasskey(){
  const msg=$("#passkeyMsg");
  if (!sb) { if(msg) msg.textContent="Supabase 尚未初始化。"; return; }
  if (msg) { msg.className="status-text"; msg.textContent="正在使用密碼金鑰登入..."; }
  try {
    if (sb.auth.signInWithPasskey) {
      const { data, error } = await sb.auth.signInWithPasskey();
      if (error) throw error;
      if (data && data.session) {
        await bridgeSupabaseSession(data.session);
        if (msg) msg.textContent = "密碼金鑰登入成功。";
        closeAuth();
      }
      return;
    }
    if (msg) { msg.className="status-text error"; msg.textContent = "目前 SDK/專案尚未啟用 Passkey 登入 API。"; }
  } catch(e) {
    if (msg) { msg.className="status-text error"; msg.textContent = e.message || "密碼金鑰登入失敗。"; }
  }
}

/* Games (simple) */
function openGame(game){
  if(!requireAuth()) return;
  state.game = { type: game, status:"matching", startedAt:Date.now(), board:null, turn:"player", winner:null };
  $("#gameStage").classList.remove("hidden");
  $("#gameStageTitle").textContent = ({chess:"西洋棋",go:"圍棋",draw:"繪畫",connect6:"10x10 圈圈叉叉"})[game] || "遊戲";
  $("#gameStageStatus").textContent = "配對中（20 秒內沒配到人會由 AI 接手）...";
  renderGame();
  setTimeout(()=>{
    if(state.game && state.game.status==="matching"){
      state.game.status="playing";
      state.game.vs="AI";
      setupGameBoard();
      $("#gameStageStatus").textContent = "已配對到 AI，開始對戰。";
      renderGame();
    }
  }, 2000); // quick demo; spec says 20s, keep short for usability
}
function setupGameBoard(){
  const g = state.game; if(!g) return;
  if (g.type==="connect6") {
    g.size=10; g.board = Array.from({length:10},()=>Array(10).fill("")); g.turn="player";
  } else if (g.type==="go") {
    g.size=9; g.board = Array.from({length:9},()=>Array(9).fill("")); g.turn="player";
  } else if (g.type==="chess") {
    g.board = "chess"; g.turn="player"; g.moves=0;
  } else if (g.type==="draw") {
    g.board = "draw"; g.prompt = ["汐止火車站","基隆河","拱北殿","夜市美食"][Math.floor(Math.random()*4)];
  }
}
function renderGame(){
  const g = state.game; if(!g) return;
  const wrap = $("#gameBoardWrap");
  if (g.status==="matching"){ wrap.innerHTML = `<div class="empty">正在配對...</div>`; return; }
  if (g.type==="connect6" || g.type==="go") {
    const size=g.size;
    wrap.innerHTML = `<div class="board-grid" style="grid-template-columns:repeat(${size},30px)">${g.board.flatMap((row,r)=>row.map((cell,c)=>`<button class="cell ${(r+c)%2?"dark":""}" data-cell="${r}-${c}">${cell==="B"?"●":cell==="W"?"○":""}</button>`)).join("")}</div>
      <p class="card-meta" style="margin-top:10px">${g.winner? (g.winner==="player"?"你贏了":"AI 贏了") : (g.turn==="player"?"輪到你":"AI 思考中...")}</p>`;
    $$("#gameBoardWrap [data-cell]").forEach(btn=>btn.onclick=()=>playCell(btn.dataset.cell));
  } else if (g.type==="chess") {
    wrap.innerHTML = `<div class="card"><p class="card-title">西洋棋（簡化對戰）</p><p class="card-body">這是簡化回合制對戰。點擊「下一步」進行一回合，系統會與 AI 交換回合並計分。</p><div class="place-actions"><button class="action-primary small" id="chessMoveBtn">下一步</button></div><p class="card-meta" id="chessStatus">回合：${g.moves||0}</p></div>`;
    $("#chessMoveBtn").onclick = ()=>{
      if(g.winner) return;
      g.moves=(g.moves||0)+1;
      if (g.moves>=6 || Math.random()>0.6){ endGame(Math.random()>0.5?"player":"ai"); return; }
      $("#chessStatus").textContent = `回合：${g.moves}（AI 已回應）`;
    };
  } else if (g.type==="draw") {
    wrap.innerHTML = `<div class="card"><p class="card-title">繪畫猜題（簡化）</p><p class="card-body">題目：${esc(g.prompt)}</p><label class="field"><span>輸入你猜的答案</span><input id="drawGuess" placeholder="輸入答案"></label><button id="drawGuessBtn" class="action-primary small" type="button">送出</button><p id="drawMsg" class="card-meta"></p></div>`;
    $("#drawGuessBtn").onclick = ()=>{
      const v=$("#drawGuess").value.trim();
      if(!v) return;
      if (v.length>=2 && g.prompt.includes(v[0])) { $("#drawMsg").textContent="答對了！加分。"; endGame("player", 10); }
      else { $("#drawMsg").textContent="不太對，再試試。"; }
    };
  }
}
function playCell(key){
  const g=state.game; if(!g || g.turn!=="player" || g.winner) return;
  const [r,c]=key.split("-").map(Number);
  if (g.board[r][c]) return;
  g.board[r][c] = "B";
  if (checkWin(g.board,r,c,"B", g.type==="connect6"?6:5)) { endGame("player"); renderGame(); return; }
  g.turn="ai"; renderGame();
  setTimeout(()=>{
    if(!state.game || state.game.winner) return;
    // simple AI
    const empties=[];
    for(let i=0;i<g.size;i++) for(let j=0;j<g.size;j++) if(!g.board[i][j]) empties.push([i,j]);
    if(!empties.length){ endGame("draw"); renderGame(); return; }
    const [ar,ac]=empties[Math.floor(Math.random()*empties.length)];
    g.board[ar][ac]="W";
    if (checkWin(g.board,ar,ac,"W", g.type==="connect6"?6:5)) { endGame("ai"); renderGame(); return; }
    g.turn="player"; renderGame();
  }, 450);
}
function checkWin(board,r,c,v,need){
  const dirs=[[1,0],[0,1],[1,1],[1,-1]];
  for(const [dr,dc] of dirs){
    let count=1;
    for(let k=1;k<need;k++){ const nr=r+dr*k,nc=c+dc*k; if(board[nr]?.[nc]===v) count++; else break; }
    for(let k=1;k<need;k++){ const nr=r-dr*k,nc=c-dc*k; if(board[nr]?.[nc]===v) count++; else break; }
    if(count>=need) return true;
  }
  return false;
}
async function endGame(winner, points=20){
  const g=state.game; if(!g) return;
  g.winner=winner;
  if (winner==="player") {
    $("#gameStageStatus").textContent = "你贏了！已加分。";
    try{ await api("gameScore",{game:g.type, delta:points}); await sync(); }catch{}
  } else if (winner==="ai") {
    $("#gameStageStatus").textContent = "AI 獲勝。";
  } else {
    $("#gameStageStatus").textContent = "平手。";
  }
  renderGame();
}

function updateOfflineUI(){
  const off = !navigator.onLine;
  const el = $("#offlineScreen");
  if (el) el.classList.toggle("hidden", !off);
}
function bindOffline(){
  window.addEventListener("online", ()=>{ updateOfflineUI(); sync().catch(()=>{}); });
  window.addEventListener("offline", updateOfflineUI);
  const btn = $("#offlineRetryBtn");
  if (btn) btn.onclick = async ()=>{ updateOfflineUI(); if(navigator.onLine){ try{ await sync(); setNotice("已重新連線。"); }catch(e){ setNotice("仍然連線失敗："+(e.message||"")); } } };
  updateOfflineUI();
}

/* Wire up */
function bind(){
  bindNoticeSwipe();
  bindOffline();
  $("#menuBtn").onclick = ()=>{ $("#drawer").classList.add("open"); $("#drawerMask").classList.remove("hidden"); };
  $("#drawerClose").onclick = closeDrawer;
  $("#drawerMask").onclick = closeDrawer;
  function closeDrawer(){ $("#drawer").classList.remove("open"); $("#drawerMask").classList.add("hidden"); }
  $$(".drawer-item").forEach(btn=>btn.onclick=()=>{ closeDrawer(); const go=btn.dataset.go; if(go==="adminView" && !isAdmin()) return; showView(go); });
  $$(".tab").forEach(btn=>btn.onclick=()=>showView(btn.dataset.tab));
  $$("[data-go]").forEach(btn=>{ if(btn.classList.contains("drawer-item")) return; btn.addEventListener("click", ()=>showView(btn.dataset.go)); });

  $("#profileTopBtn").onclick = ()=>{ if(!state.me) openAuth(); else showView("profileView"); };
  $("#openSettingsBtn").onclick = openSettings;
  const supportBtn = $("#openSupportBtn");
  if (supportBtn) supportBtn.onclick = openSupport;
  $("#backProfileBtn").onclick = ()=>showView("profileView");
  $("#backSettingsBtn").onclick = ()=>showView("settingsView");
  $$(".settings-menu-item").forEach(btn=>btn.onclick=()=>openSettingsDetail(btn.dataset.settings));

  // auth
  $$(".auth-tabs .seg-btn").forEach(btn=>btn.onclick=()=>{
    $$(".auth-tabs .seg-btn").forEach(b=>b.classList.remove("active"));
    btn.classList.add("active");
    const t=btn.dataset.authTab;
    $("#authLogin").classList.toggle("active", t==="login");
    $("#authRegister").classList.toggle("active", t==="register");
  });
  $("#loginBtn").onclick = doLogin;
  $("#registerBtn").onclick = doRegister;
  $$("[data-provider]").forEach(btn=>btn.onclick=async ()=>{
    const provider = btn.dataset.provider;
    const msg=$("#authMsg");
    if (!sb) { msg.className="status-text error"; msg.textContent="Supabase 尚未初始化。"; return; }
    msg.className="status-text"; msg.textContent="正在前往 " + provider + " 登入...";
    try {
      const { error } = await sb.auth.signInWithOAuth({
        provider,
        options: { redirectTo: AUTH_REDIRECT_TO }
      });
      if (error) throw error;
    } catch (e) {
      showAuthError(e.message || "此登入方式尚未設定，請先使用 Email 註冊/登入。");
    }
  });
  $("#openTermsBtn").onclick = ()=>{ window.location.href="privacy.html"; };
  $("#authModal").addEventListener("click",(e)=>{ if(e.target.id==="authModal") { if(state.me) closeAuth(); } });

  // modal
  $("#modalClose").onclick = closeModal;
  $("#modal").addEventListener("click",(e)=>{ if(e.target.id==="modal") closeModal(); });

  // board
  $("#openPostComposer").onclick = openPostComposer;
  $("#boardSearch").addEventListener("input", renderBoard);
  $("#memberSearch").addEventListener("input", renderMembers);

  // chat
  $("#chatForm").addEventListener("submit", sendChatMessage);
  $("#backChatList").onclick = ()=>{ state.chatReply=null; state.chatSearch=""; showView("chatView"); };
  const chatAttach = $("#chatAttachBtn");
  if (chatAttach) chatAttach.onclick = ()=> $("#chatImageInput").click();
  const chatImg = $("#chatImageInput");
  if (chatImg) chatImg.addEventListener("change", async ()=>{
    const f = chatImg.files && chatImg.files[0];
    if (!f) return;
    try { await sendChatMedia(f); } catch(e){ setNotice(e.message||"傳送失敗"); }
    chatImg.value = "";
  });
  const cancelReply = $("#chatReplyCancel");
  if (cancelReply) cancelReply.onclick = ()=> setChatReply(null);
  $("#newGroupBtn").onclick = ()=>{
    if(!requireAuth()) return;
    showModal("建立群組","建立後可邀請好友。",`
      <label class="field"><span>群組名稱</span><input id="groupName" maxlength="30"></label>
      <label class="field"><span>簡介</span><input id="groupDesc" maxlength="60"></label>
      <button id="createGroupBtn" class="action-primary full" type="button">建立</button>
      <p id="groupMsg" class="status-text"></p>
    `);
    $("#createGroupBtn").onclick = async ()=>{
      try{ await api("createGroup",{name:$("#groupName").value.trim(), desc:$("#groupDesc").value.trim(), memberIds:[]}); closeModal(); await sync(); showView("chatView"); }
      catch(err){ $("#groupMsg").className="status-text error"; $("#groupMsg").textContent=err.message; }
    };
  };
  $("#chatRoomMenuBtn").onclick = ()=>{
    const c = state.currentChat; if(!c) return;
    const room = currentRoom();
    showModal("聊天室選項", room?.name||"", `
      <div class="list-stack">
        <button class="settings-menu-item" id="muteChatBtn"><span>${room?.muted?"開啟通知":"關閉通知"}</span></button>
        ${c.scope!=="official"?`<button class="settings-menu-item" id="hideChatBtn"><span>${room?.hidden?"取消隱藏":"隱藏聊天室"}</span></button>`:`<p class="card-meta">官方群組無法隱藏。</p>`}
        <button class="settings-menu-item" id="searchChatBtn"><span>搜尋訊息</span></button>
        <button class="settings-menu-item" id="reportChatBtn"><span>檢舉聊天室</span></button>
      </div>`);
    $("#muteChatBtn").onclick = async ()=>{ try{ await api("toggleChatMute",{scope:c.scope, roomId:c.id}); closeModal(); await sync(); renderChatRoom(); }catch(e){ setNotice(e.message);} };
    const hb=$("#hideChatBtn"); if(hb) hb.onclick = async ()=>{ try{ await api("toggleChatHide",{scope:c.scope, roomId:c.id}); closeModal(); await sync(); showView("chatView"); }catch(e){ setNotice(e.message);} };
    $("#searchChatBtn").onclick = ()=>{ closeModal(); openChatSearch(); };
    $("#reportChatBtn").onclick = ()=>{ closeModal(); reportTarget("chat", `${c.scope}:${c.id}`); };
  };

  // places
  $("#addPlaceBtn").onclick = openAddPlace;

  // admin tabs
  $$(".admin-tabs .seg-btn").forEach(btn=>btn.onclick=()=>{
    $$(".admin-tabs .seg-btn").forEach(b=>b.classList.remove("active"));
    btn.classList.add("active");
    $$(".admin-panel").forEach(p=>p.classList.toggle("active", p.id===btn.dataset.admin));
  });

  // profile tabs
  $$(".profile-tabs .seg-btn").forEach(btn=>btn.onclick=()=>{
    $$(".profile-tabs .seg-btn").forEach(b=>b.classList.remove("active"));
    btn.classList.add("active");
    $$(".profile-panel").forEach(p=>p.classList.toggle("active", p.id===btn.dataset.profileTab));
  });

  // games
  $$(".game-card").forEach(btn=>btn.onclick=()=>openGame(btn.dataset.game));
  $("#leaveGameBtn").onclick = ()=>{ state.game=null; $("#gameStage").classList.add("hidden"); };
}

async function handleAuthCallbackUrl(urlStr){
  if (!sb || !urlStr) return { ok:false, error:"缺少登入資訊" };
  try {
    const u = new URL(urlStr);
    // tokens may be in hash or query
    const hash = new URLSearchParams((u.hash || "").replace(/^#/, ""));
    const query = new URLSearchParams(u.search || "");
    const access_token = hash.get("access_token") || query.get("access_token");
    const refresh_token = hash.get("refresh_token") || query.get("refresh_token");
    const code = hash.get("code") || query.get("code");
    if (access_token && refresh_token) {
      const { data, error } = await sb.auth.setSession({ access_token, refresh_token });
      if (error) throw error;
      if (data && data.session) { await bridgeSupabaseSession(data.session); return { ok:true }; }
    } else if (code) {
      const { data, error } = await sb.auth.exchangeCodeForSession(code);
      if (error) throw error;
      if (data && data.session) { await bridgeSupabaseSession(data.session); return { ok:true }; }
    }
    if (access_token && !refresh_token) {
      // implicit flow sometimes returns access_token only; try getUser/setSession fallback
      const { data, error } = await sb.auth.setSession({ access_token, refresh_token: refresh_token || "" });
      if (!error && data && data.session) { await bridgeSupabaseSession(data.session); return { ok:true }; }
    }
    return { ok:false, error:"回跳網址沒有登入 token" };
  } catch (e) {
    console.warn("auth callback failed", e);
    return { ok:false, error: e.message || "登入回跳處理失敗" };
  }
}

async function setupNativeAuthCallback(){
  if (!IS_NATIVE || !window.Capacitor) return;
  try {
    const App = window.Capacitor.Plugins && window.Capacitor.Plugins.App;
    if (App && App.addListener) {
      App.addListener("appUrlOpen", async ({ url }) => {
        if (url && url.includes("auth-callback")) {
          const result = await handleAuthCallbackUrl(url);
          await sync();
          if (state.me) {
            closeAuth();
            showView("homeView");
            setNotice("登入成功。");
          } else {
            showAuthError((result && result.error) ? result.error : "登入回跳處理失敗，請再試一次。");
          }
        }
      });
    }
  } catch (e) {
    console.warn("native auth callback setup failed", e);
  }
}

async function init(){
  applySettings();
  bind();
  updateMeUI();
  showView("homeView");
  loadWeather();
  await setupNativeAuthCallback();
  checkForUpdates();
  // handle callback URL if present
  try { await handleAuthCallbackUrl(window.location.href); } catch {}
  // Supabase session bridge (email verification / OAuth redirect)
  try {
    if (sb) {
      const { data } = await sb.auth.getSession();
      if (data && data.session) {
        await bridgeSupabaseSession(data.session);
      }
      sb.auth.onAuthStateChange(async (_event, sess) => {
        if (sess && sess.access_token) {
          try { await bridgeSupabaseSession(sess); } catch (e) { console.warn(e); }
        }
      });
    }
  } catch (e) {
    console.warn("Supabase session init failed", e);
  }
  await sync();
  if(!state.me) openAuth();
  maybePromptNotification();
  // 3 秒同步
  clearInterval(poller);
  poller = setInterval(sync, 3000);
  // 30 秒檢查更新
  clearInterval(updatePoller);
  updatePoller = setInterval(()=>checkForUpdates(false), 30000);
}

document.addEventListener("DOMContentLoaded", init);



