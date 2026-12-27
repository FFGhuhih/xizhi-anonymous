"use strict";
/* 汐止匿名版 App v2 */
const LOCAL_VERSION = "1.2.34";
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
const setText = (sel, val) => { const el = typeof sel === "string" ? $(sel) : sel; if (el) el.textContent = val; };
const MAX_UPLOAD_BYTES = 3 * 1024 * 1024; // Vercel 請求上限約 4.5MB，base64 後保留安全空間
function readFileBase64(file){
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => { const s = String(reader.result || ""); const i = s.indexOf(","); resolve(i >= 0 ? s.slice(i + 1) : s); };
    reader.onerror = () => reject(new Error("讀取檔案失敗。"));
    reader.readAsDataURL(file);
  });
}
async function compressImageFile(file, maxDim = 1600, quality = 0.85){
  if (!(file.type || "").startsWith("image/") || /gif/i.test(file.type || "") || file.size <= 900 * 1024) return file;
  let url = "";
  try {
    url = URL.createObjectURL(file);
    const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error("image")); im.src = url; });
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    const scale = Math.min(1, maxDim / Math.max(iw, ih));
    const w = Math.max(1, Math.round(iw * scale)), h = Math.max(1, Math.round(ih * scale));
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h); ctx.drawImage(img, 0, 0, w, h);
    const blob = await new Promise(r => c.toBlob(r, "image/jpeg", quality));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], (file.name || "image").replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch { return file; }
  finally { if (url) { try { URL.revokeObjectURL(url); } catch {} } }
}
const uidShort = (u) => u && u.uid ? u.uid : "—";
const svgOpen = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
const IC = {
  like: svgOpen + '<path d="M7 10v10H4a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1h3Zm0 0 4-6.8a1.6 1.6 0 0 1 3 .8V9h4.4a2 2 0 0 1 2 2.3l-1.1 6.9A2.4 2.4 0 0 1 16.9 20H7"/></svg>',
  fav: svgOpen + '<path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z"/></svg>',
  comment: svgOpen + '<path d="M21 12a8 8 0 0 1-8 8H8l-4 3v-5.5A8 8 0 0 1 13 4a8 8 0 0 1 8 8Z"/></svg>',
  flag: svgOpen + '<path d="M5 21V4"/><path d="M5 4h11l-1 4 4 2-4 2 1 4H5"/></svg>',
  trash: svgOpen + '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>',
  map: svgOpen + '<path d="M12 22s7-5.4 7-11.2A7 7 0 1 0 5 10.8C5 16.6 12 22 12 22Z"/><circle cx="12" cy="10" r="2.6"/></svg>',
  star: svgOpen + '<path d="m12 3 2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 17l-5.4 2.8 1.1-6.1L3.2 9.4l6.1-.8L12 3Z"/></svg>',
  edit: svgOpen + '<path d="M4 20h4l10-10-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/></svg>',
  x: svgOpen + '<path d="M6 6l12 12M18 6 6 18"/></svg>',
  check: svgOpen + '<path d="m5 12 4.5 4.5L19 7"/></svg>'
};
/* WMO 天氣代碼 → 中文說明與 SVG 圖示 */
const WEATHER_MAP = {
  0:"晴朗",1:"大致晴朗",2:"多雲",3:"陰天",45:"有霧",48:"霧",
  51:"毛毛雨",53:"毛毛雨",55:"毛毛雨",56:"凍毛毛雨",57:"凍毛毛雨",
  61:"小雨",63:"中雨",65:"大雨",66:"凍雨",67:"凍雨",
  71:"小雪",73:"小雪",75:"大雪",77:"雪粒",80:"陣雨",81:"陣雨",82:"強陣雨",85:"陣雪",86:"強陣雪",
  95:"雷雨",96:"雷雨伴冰雹",99:"強雷雨伴冰雹"
};
function WEATHER_ICON(code){
  const c = Number(code);
  const open = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  if (c === 0 || c === 1) return open + '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M3 12h2M19 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  if (c === 2) return open + '<path d="M7 18a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 10.5a3.8 3.8 0 0 1 .4 7.5H7z"/><circle cx="8" cy="6" r="2.4"/><path d="M8 2.6v.6M4.4 6h.6M11 6h.6M5.5 3.5l.4.4"/></svg>';
  if (c === 45 || c === 48) return open + '<path d="M4 8h12M6 12h14M4 16h11M3 20h7"/></svg>';
  if (c >= 51 && c <= 67 || c >= 80 && c <= 82) return open + '<path d="M7 14a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 6.5a3.8 3.8 0 0 1 .4 7.5H7z"/><path d="M8 17l-1 3M12 17l-1 3M16 17l-1 3"/></svg>';
  if (c >= 71 && c <= 77 || c === 85 || c === 86) return open + '<path d="M7 14a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 6.5a3.8 3.8 0 0 1 .4 7.5H7z"/><path d="M8 17.5h.01M12 19.5h.01M16 17.5h.01M10 21h.01M14 21h.01"/></svg>';
  if (c >= 95) return open + '<path d="M7 14a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 6.5a3.8 3.8 0 0 1 .4 7.5H7z"/><path d="M13 15l-2.5 4h3L11 23"/></svg>';
  return open + '<path d="M7 18a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 10.5a3.8 3.8 0 0 1 .4 7.5H7z"/></svg>';
}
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
  if (!state.me) return; // 登入後才詢問，第一次開啟不會被打擾
  if (!("Notification" in window)) return;
  if (Notification.permission !== "default") return; // 已允許或已封鎖都不再詢問
  if (store.get(NOTIF_PROMPT_KEY, "") === "1") return;
  store.set(NOTIF_PROMPT_KEY, "1");
  setNotice("要開啟聊天室新訊息通知嗎？", "開啟通知", async ()=>{ await requestNotifyPermission(); });
}
function notifyChatMessage(title, body){
  if (!canNotify()) return;
  try {
    const n = new Notification(title || "汐止匿名版", { body: (body||"").slice(0, 120), icon: "icon.svg", badge: "icon.svg", tag: "xizhi-chat-" + Date.now() });
    setTimeout(()=>{ try{ n.close(); }catch{} }, 8000);
  } catch {}
}

const DEFAULT_SETTINGS = { theme:"system", fontSize:"standard", animations:true, notify:true, colorblind:"none" };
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
  myTesterApplication: null,
  openComments: [], // 匿名版展開中的留言區
  commentDrafts: {}, // 匿名版留言草稿（避免輪詢清掉輸入）
  currentChat: null, // {scope, id}
  chatReply: null,
  chatSearch: "",
  game: null,
  syncTimer: null,
};
let poller = null;
let updatePoller = null;
let lastPromptedUpdateVersion = "";
let _sessionBridged = false;

function saveSettings(){ store.set("xizhi_settings_v2", settings); }
function saveSession(){ if(session) store.set("xizhi_session_v2", session); else store.del("xizhi_session_v2"); }
function showToast(msg){ if(!msg) return; setNotice(msg, null, 1800); }
function pushInAppNotification(title, body){
  try{
    if(!state.me) return;
    state.me.notifications = Array.isArray(state.me.notifications)?state.me.notifications:[];
    state.me.notifications.unshift({ id:'local-'+Date.now(), ts:Date.now(), read:false, title:title||'通知', body:body||'' });
    renderNotifBadge();
  }catch{}
}
function applySettings(){
  const root=document.documentElement;
  const dark = settings.theme==="dark" || (settings.theme==="system" && matchMedia("(prefers-color-scheme: dark)").matches);
  root.dataset.theme = dark ? "dark":"light";
  root.dataset.font = settings.fontSize || "standard";
  root.dataset.animations = settings.animations===false ? "off":"on";
  root.dataset.colorblind = settings.colorblind || "none";
  const meta=$("#metaThemeColor");
  if(meta) meta.setAttribute("content", dark ? "#0d2136" : "#0f766e");
}

async function api(action, body={}, method="POST"){
  const headers = {"Content-Type":"application/json"};
  if (session && session.token) headers["Authorization"] = "Bearer " + session.token;
  const url = API_BASE + "/api/data" + (method==="GET"?`?action=${encodeURIComponent(action)}`:"");
  let res;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: method==="GET" ? undefined : JSON.stringify({ action, token: session?.token || "", ...body })
    });
  } catch {
    throw new Error("目前無法連線到伺服器，請確認網路後再試一次。");
  }
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch {}
  if (!res.ok || !data || data.error) {
    let detail = (data && (data.error || data.detail)) || text.slice(0, 200) || "無回應內容";
    detail = String(detail).replace(/^伺服器錯誤：/, "系統暫時無法使用：");
    if (res.status === 413) detail = "資料量太大，請縮小檔案後再試。";
    if (res.status >= 500 && !(data && data.error)) detail = "系統暫時無法使用，請稍後再試。";
    const err = new Error(detail);
    err.status = res.status;
    throw err;
  }
  return data;
}

let noticeTimer = null;
async function uploadFile(file, opts={}){
  if (!file) throw new Error("沒有檔案。");
  let outFile = file;
  if ((file.type||"").startsWith("image/") && opts.crop === true) {
    outFile = await cropImageFile(file, opts).catch((err)=>{ if (err && err.cancelled) throw new Error("已取消上傳。"); return file; });
  }
  if ((outFile.type||"").startsWith("image/")) outFile = await compressImageFile(outFile, opts.maxDim || 1600, 0.85);
  if (outFile.size > MAX_UPLOAD_BYTES) {
    throw new Error((outFile.type||"").startsWith("video/") ? "影片需小於 3MB，請縮短片長或改上傳圖片。" : "檔案需小於 3MB。");
  }
  const dataBase64 = await readFileBase64(outFile);
  let res;
  try {
    res = await fetch((API_BASE||"") + "/api/upload", {
      method:"POST",
      headers: { "Content-Type":"application/json", ...(session?.token?{"Authorization":"Bearer "+session.token}:{}) },
      body: JSON.stringify({ filename: outFile.name || file.name || "upload", contentType: outFile.type || file.type || "application/octet-stream", dataBase64 })
    });
  } catch {
    throw new Error("上傳失敗，請確認網路連線後再試。");
  }
  const text = await res.text();
  let data = null; try{ data = JSON.parse(text); }catch{}
  if(!res.ok || !data || !data.url){
    const detail = res.status === 413 ? "檔案太大（上限約 3MB）。" : ((data && (data.error||data.detail)) || text.slice(0,200) || "上傳失敗");
    throw new Error(String(detail).replace(/^上傳失敗：/, ""));
  }
  return data.url;
}

function cropImageFile(file, opts = {}) {
  const title = opts.title || "裁切圖片";
  const aspect = opts.aspect === null ? null : (opts.aspect || 1);
  const outputWidth = opts.outputWidth || 960;
  const outputHeight = opts.outputHeight || (aspect ? Math.round(outputWidth / aspect) : 960);
  const round = !!opts.round;
  const freeform = !!opts.freeform || aspect === null;
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      // crop rect in image coords
      let cw = iw, ch = ih;
      if (aspect) { if (cw/ch > aspect) cw = ch*aspect; else ch = cw/aspect; }
      else { cw = iw*0.92; ch = ih*0.92; }
      let cx = (iw-cw)/2, cy = (ih-ch)/2;
      const minSize = 40;
      const wrap = document.createElement("div");
      wrap.className = "modal";
      wrap.innerHTML = `
        <div class="sheet" style="max-width:560px">
          <div class="sheet-head"><div><h3>${esc(title)}</h3><p class="muted" style="margin:4px 0 0">拖動四角可調整裁切範圍，拖動框內可移動。</p></div><button id="cropClose" class="icon-btn" type="button" aria-label="關閉">${IC.close}</button></div>
          <div class="cropper-wrap">
            <div class="crop-stage" id="cropStage" style="position:relative;touch-action:none;user-select:none;max-height:52vh;overflow:hidden;border-radius:14px;background:#111">
              <canvas id="cropCanvas" width="1200" height="900" style="width:100%;height:auto;display:block"></canvas>
              <div id="cropBox" style="position:absolute;border:2px solid #2dd4bf;box-shadow:0 0 0 9999px rgba(0,0,0,.45);cursor:move;">
                <div class="crop-handle" data-h="nw" style="left:-7px;top:-7px"></div>
                <div class="crop-handle" data-h="ne" style="right:-7px;top:-7px"></div>
                <div class="crop-handle" data-h="sw" style="left:-7px;bottom:-7px"></div>
                <div class="crop-handle" data-h="se" style="right:-7px;bottom:-7px"></div>
              </div>
            </div>
            <div style="display:flex;gap:8px;margin-top:12px">
              <button id="cropCancel" class="action-plain" type="button" style="flex:1">取消</button>
              <button id="cropOk" class="action-primary" type="button" style="flex:1">使用這張</button>
            </div>
          </div>
        </div>`;
      document.body.appendChild(wrap);
      const canvas = wrap.querySelector("#cropCanvas");
      const ctx = canvas.getContext("2d");
      const stage = wrap.querySelector("#cropStage");
      const box = wrap.querySelector("#cropBox");
      // fit canvas to image
      const maxW = 1200;
      const scale = Math.min(1, maxW/iw);
      canvas.width = Math.round(iw*scale);
      canvas.height = Math.round(ih*scale);
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      function draw(){
        ctx.clearRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(img,0,0,canvas.width,canvas.height);
        // position box
        const r = canvas.getBoundingClientRect();
        const sr = stage.getBoundingClientRect();
        const sx = r.width / canvas.width;
        const sy = r.height / canvas.height;
        const ox = r.left - sr.left;
        const oy = r.top - sr.top;
        box.style.left = (ox + cx*scale*sx) + 'px';
        box.style.top = (oy + cy*scale*sy) + 'px';
        box.style.width = (cw*scale*sx) + 'px';
        box.style.height = (ch*scale*sy) + 'px';
        box.style.borderRadius = round ? '999px' : '6px';
      }
      draw();
      window.addEventListener('resize', draw);
      let drag = null;
      function getPos(e){ const t=e.touches?e.touches[0]:e; return {x:t.clientX,y:t.clientY}; }
      function onDown(e){
        const h = e.target && e.target.dataset ? e.target.dataset.h : null;
        const p = getPos(e);
        drag = { mode: h ? 'resize' : 'move', handle:h, start:p, cx,cy,cw,ch };
        e.preventDefault();
      }
      box.addEventListener('mousedown', onDown);
      box.addEventListener('touchstart', onDown, {passive:false});
      function onMove(e){
        if(!drag) return;
        const p=getPos(e);
        const r = canvas.getBoundingClientRect();
        const sx = canvas.width / r.width / scale;
        const sy = canvas.height / r.height / scale;
        const dx = (p.x-drag.start.x)*sx;
        const dy = (p.y-drag.start.y)*sy;
        if(drag.mode==='move'){
          cx = Math.min(iw-drag.cw, Math.max(0, drag.cx + dx));
          cy = Math.min(ih-drag.ch, Math.max(0, drag.cy + dy));
        } else {
          let nx=drag.cx, ny=drag.cy, nw=drag.cw, nh=drag.ch;
          const h=drag.handle;
          if(h.includes('e')) nw = Math.max(minSize, drag.cw + dx);
          if(h.includes('s')) nh = Math.max(minSize, drag.ch + dy);
          if(h.includes('w')) { nw = Math.max(minSize, drag.cw - dx); nx = drag.cx + (drag.cw - nw); }
          if(h.includes('n')) { nh = Math.max(minSize, drag.ch - dy); ny = drag.cy + (drag.ch - nh); }
          if(aspect){
            // keep aspect by adjusting height from width
            if(h==='se'||h==='ne'||h==='e'||h==='w'||h==='nw'||h==='sw'){
              nh = nw / aspect;
              if(h.includes('n')) ny = drag.cy + (drag.ch - nh);
            }
          }
          // clamp
          if(nx<0){ nw+=nx; nx=0; }
          if(ny<0){ nh+=ny; ny=0; }
          if(nx+nw>iw) nw=iw-nx;
          if(ny+nh>ih) nh=ih-ny;
          if(nw>=minSize && nh>=minSize){ cx=nx; cy=ny; cw=nw; ch=nh; }
        }
        draw();
        e.preventDefault();
      }
      function onUp(){ drag=null; }
      window.addEventListener('mousemove', onMove);
      window.addEventListener('touchmove', onMove, {passive:false});
      window.addEventListener('mouseup', onUp);
      window.addEventListener('touchend', onUp);
      function cleanup(){ window.removeEventListener('resize',draw); window.removeEventListener('mousemove',onMove); window.removeEventListener('touchmove',onMove); window.removeEventListener('mouseup',onUp); window.removeEventListener('touchend',onUp); wrap.remove(); URL.revokeObjectURL(url); }
      wrap.querySelector('#cropClose').onclick = ()=>{ cleanup(); reject(new Error('已取消裁切')); };
      wrap.querySelector('#cropCancel').onclick = ()=>{ cleanup(); reject(new Error('已取消裁切')); };
      wrap.querySelector('#cropOk').onclick = ()=>{
        const out = document.createElement('canvas');
        const ow = aspect ? outputWidth : Math.round(Math.min(outputWidth, cw));
        const oh = aspect ? outputHeight : Math.round(Math.min(outputHeight, ch));
        out.width = ow; out.height = oh;
        const octx = out.getContext('2d');
        octx.fillStyle = '#fff'; octx.fillRect(0,0,ow,oh);
        octx.drawImage(img, cx, cy, cw, ch, 0, 0, ow, oh);
        out.toBlob((blob)=>{
          cleanup();
          if(!blob) return reject(new Error('圖片裁切失敗'));
          const name = (file.name||'image').replace(/.[^.]+$/, '') + '.jpg';
          resolve(new File([blob], name, {type:'image/jpeg'}));
        }, 'image/jpeg', 0.9);
      };
    };
    img.onerror = ()=>{ URL.revokeObjectURL(url); reject(new Error('圖片載入失敗')); };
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
      <p class="card-title">準備好要更新了嗎？</p>
      <p class="card-meta" style="margin-top:6px">${IS_NATIVE ? "更新時會開啟瀏覽器下載新的安裝檔；下載完成後點開檔案即可覆蓋安裝，資料不會被清除。" : "更新時會清除舊版快取並重新載入頁面，約需幾秒鐘。"}</p>
      <div id="updateProgressWrap" class="hidden" style="margin-top:12px">
        <div style="height:10px;background:var(--line);border-radius:999px;overflow:hidden"><div id="updateProgressBar" style="height:100%;width:0%;background:linear-gradient(90deg,var(--accent),#2dd4bf);transition:width .2s"></div></div>
        <p id="updateProgressText" class="card-meta" style="margin-top:8px">準備中...</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">
        <button id="startUpdateBtn" class="action-primary small" type="button">立即更新</button>
        <button id="laterUpdateBtn" class="action-plain small" type="button">稍後</button>
      </div>
    </div>
  `);
  const later = $("#laterUpdateBtn"); if (later) later.onclick = ()=>{ _updateStarted = false; closeModal(); };
  const start = $("#startUpdateBtn"); if (start) start.onclick = ()=>startAppUpdate(v, apkUrl);
}

let _updateStarted = false;

// 次數計時：用於偵測「使用者正在輸入中」，避免同步時造成閃現
let lastInputTime = 0;
const INPUT_DEBOUNCE = 1500; // 輸入後 1.5 秒視為「輸入中」
async function startAppUpdate(v, apkUrl){
  if (_updateStarted) return;
  _updateStarted = true;
  const wrap = $("#updateProgressWrap");
  const bar = $("#updateProgressBar");
  const txt = $("#updateProgressText");
  const btn = $("#startUpdateBtn");
  if (wrap) wrap.classList.remove("hidden");
  if (btn) btn.disabled = true;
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

  // Native APK: 開啟外部下載連結（Capacitor 會把外部網址交給系統瀏覽器下載）
  try {
    setP(30, "正在開啟瀏覽器下載更新檔...");
    const url = String(apkUrl || "");
    if (!/^https:\/\//i.test(url)) throw new Error("更新連結無效。");
    window.location.href = url;
    setTimeout(()=>{
      setP(100, "已開啟下載頁面，請在瀏覽器下載完成後點開 APK 覆蓋安裝。");
      if(btn){ btn.disabled = false; btn.textContent = "重新開啟下載"; btn.onclick = ()=>{ window.location.href = url; }; }
      _updateStarted = false;
    }, 1200);
  } catch(e) {
    setP(0, "更新失敗：" + (e.message||"未知錯誤"));
    if(btn) btn.disabled = false;
    _updateStarted = false;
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
function closeModal(){
  const cc = window.__cropCancel;
  window.__cropCancel = null;
  if (cc) { try { cc(); } catch {} }
  $("#modal").classList.add("hidden");
  $("#modalBody").innerHTML="";
}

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
  const topAvatar = $("#topAvatar");
  if (topAvatar) {
    topAvatar.textContent = me ? (me.name||"我").slice(0,1) : "我";
    if (me && me.avatar) { topAvatar.style.backgroundImage = `url('${me.avatar}')`; topAvatar.style.backgroundSize="cover"; topAvatar.style.color="transparent"; }
    else { topAvatar.style.backgroundImage=""; topAvatar.style.color=""; }
  }
  const drawerUser = $("#drawerUserName");
  if (drawerUser) drawerUser.textContent = me ? `${me.name} (${roleLabel(me.role)})` : "尚未登入";
  const drawerVer = $("#drawerVersion");
  if (drawerVer) drawerVer.textContent = LOCAL_VERSION;
  $$(".admin-only").forEach(el=>el.classList.toggle("hidden", !isAdmin()));
  if ($("#profileName")) $("#profileName").textContent = me ? me.name : "尚未登入";
  if ($("#profileUid")) $("#profileUid").textContent = "UID " + (me ? uidShort(me) : "—");
  if ($("#profileLocation")) $("#profileLocation").textContent = "位置 " + (me ? (me.location || "未知") : "—");
  if ($("#profileBio")) $("#profileBio").textContent = me ? (me.bio || "這位使用者還沒有填寫簡介。") : "登入後可編輯個人檔案。";
  const avatar = $("#profileAvatar");
  if (avatar) {
    avatar.textContent = me ? (me.name||"我").slice(0,1) : "我";
    avatar.style.backgroundImage = me && me.avatar ? `url('${me.avatar}')` : "";
    avatar.style.color = me && me.avatar ? "transparent" : "";
  }
  const banner = $("#profileBanner");
  if (banner) banner.style.backgroundImage = me && me.banner ? `url('${me.banner}')` : "";
  const badges = $("#profileBadges");
  if (badges) {
    badges.innerHTML = "";
    if (me) {
      const b = [`<span class="badge">${esc(roleLabel(me.role))}</span>`];
      (me.badges||[]).forEach(x=>b.push(`<span class="badge">${esc(x)}</span>`));
      badges.innerHTML = b.join("");
    }
  }
  const greet = $("#heroGreeting");
  if (greet) greet.textContent = me ? `你好，${me.name}。今天想先看看哪個功能？` : "先逛逛公開內容；想發文、聊天或玩遊戲時再登入即可。";
  const heroLogin = $("#heroLoginBtn");
  if (heroLogin) heroLogin.classList.toggle("hidden", !!me);
  const heroProfile = $("#heroProfileBtn");
  if (heroProfile) heroProfile.classList.toggle("hidden", !me);
  const guestHint = $("#settingsGuestHint");
  if (guestHint) guestHint.classList.toggle("hidden", !!me);
  const drawerAdmin = $(".drawer-item.admin-only");
  if (drawerAdmin) drawerAdmin.classList.toggle("hidden", !isAdmin());
}

function showView(id){
  const changed = state.view !== id;
  state.view = id;
  $$(".view").forEach(v=>v.classList.toggle("active", v.id===id));
  $$(".drawer-item").forEach(b=>b.classList.toggle("active", b.dataset.go===id));
  $$(".tab").forEach(b=>b.classList.toggle("active", b.dataset.tab===id || (id==="chatRoomView" && b.dataset.tab==="chatView")));
  const titles = {
    homeView:["首頁","汐止在地社群"], membersView:["成員","查看成員與私訊"], boardView:["聊天版","可匿名或實名發文"],
    chatView:["聊天","官方群組與私訊"], chatRoomView:["聊天","聊天室"], gamesView:["遊戲","配對對戰與排行榜"],
    announceView:["公告","站務與重要通知"], placesView:["景點","汐止景點與評價"], adminView:["管理面板","站務管理"],
    profileView:["個人檔案","你的帳戶資訊"], settingsView:["設定與說明","個人化與帳號設定"],
    notificationsView:["通知","通知中心"], shopView:["商店","頭像框與簡介特效"],
    applyView:["申請與建議","測試員申請與建議"], supportView:["客服","聯絡管理員"],
    settingsDetailView:["設定",""]
  };
  const t = titles[id] || ["汐止匿名版",""];
  $("#pageTitle").textContent = t[0];
  $("#pageSub").textContent = t[1];
  if (changed) { try { window.scrollTo({ top: 0, behavior: "auto" }); } catch {} }
  if (id==="profileView") renderProfilePanels();
  if (id==="membersView") renderMembers();
  if (id==="boardView") renderBoard();
  if (id==="chatView") renderChatList();
  if (id==="announceView") renderAnnouncements();
  if (id==="placesView") renderPlaces();
  if (id==="gamesView") renderLeaderboard();
  if (id==="adminView") renderAdmin();
  if (id==="homeView") renderHomeAnnouncements();
  if (id==="notificationsView") renderNotifications();
  if (id==="shopView") renderShop();
  if (id==="supportView") renderSupportView();
  if (id==="applyView") renderApplyView();
}

/* Weather */
async function loadWeather(){
  const setText = (sel, val) => { const el = $(sel); if (el) el.textContent = val; };
  const fc = $("#weatherForecast");
  const ctrl = new AbortController();
  const timer = setTimeout(()=>{ try{ ctrl.abort(); }catch{} }, 9000);
  try{
    const [wRes, aRes] = await Promise.all([
      fetch("https://api.open-meteo.com/v1/forecast?latitude=25.066&longitude=121.655&current=temperature_2m,apparent_temperature,precipitation_probability,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FTaipei&forecast_days=4", {signal: ctrl.signal}),
      fetch("https://air-quality-api.open-meteo.com/v1/air-quality?latitude=25.066&longitude=121.655&current=pm2_5,pm10,us_aqi&timezone=Asia%2FTaipei", {signal: ctrl.signal}).catch(()=>null)
    ]);
    if (!wRes.ok) throw new Error("weather " + wRes.status);
    const j = await wRes.json();
    const a = aRes && aRes.ok ? await aRes.json().catch(()=>null) : null;
    const c = j.current || {};
    const code = Number(c.weather_code ?? 0);
    setText("#weatherTemp", Math.round(c.temperature_2m ?? 0) + "°C");
    setText("#weatherDesc", "汐止 · " + (WEATHER_MAP[code] || "天氣"));
    setText("#weatherFeels", "體感 " + Math.round(c.apparent_temperature ?? 0) + "°C");
    setText("#weatherRain", "降雨 " + Math.round(c.precipitation_probability ?? 0) + "%");
    setText("#weatherWind", "風 " + Math.round(c.wind_speed_10m ?? 0) + " km/h");
    const wi = $("#weatherIcon"); if (wi) wi.innerHTML = WEATHER_ICON(code);
    let aqiTxt = "空氣 --";
    const ac = a && a.current ? a.current : null;
    if (ac) {
      const aqi = ac.us_aqi != null ? Math.round(ac.us_aqi) : null;
      const pm25 = ac.pm2_5 != null ? Math.round(ac.pm2_5) : null;
      if (aqi != null) {
        const aqiLabel = aqi<=50?"空氣 良好":aqi<=100?"空氣 普通":aqi<=150?"空氣 敏感族群注意":aqi<=200?"空氣 不健康":"空氣 非常不健康";
        aqiTxt = aqiLabel + " AQI " + aqi + (pm25 != null ? " · PM2.5 " + pm25 : "");
      } else if (pm25 != null) {
        aqiTxt = "PM2.5 " + pm25;
      }
    }
    setText("#weatherAqi", aqiTxt);
    const daily = (j.daily||{});
    const days = (daily.time||[]).slice(0,4).map((t,i)=>({
      t, code:Number((daily.weather_code||[])[i]??0),
      max: Math.round((daily.temperature_2m_max||[])[i]??0),
      min: Math.round((daily.temperature_2m_min||[])[i]??0),
      rain: Math.round((daily.precipitation_probability_max||[])[i]??0)
    }));
    const labels = ["今天","明天","後天","第4天"];
    if (fc) fc.innerHTML = days.length ? days.map((d,i)=>`
      <div class="forecast-item">
        <div class="f-day">${labels[i]||String(d.t).slice(5)}</div>
        <div class="f-icon">${WEATHER_ICON(d.code)}</div>
        <div class="f-temp">${d.max}° / ${d.min}°</div>
        <div class="f-rain">雨 ${d.rain}%</div>
      </div>`).join("") : `<div class="forecast-item" style="grid-column:1/-1"><div class="f-day">目前沒有天氣預報資料</div></div>`;
  }catch{
    setText("#weatherDesc", "汐止 · 天氣暫時無法載入");
    setText("#weatherAqi", "空氣 --");
    if (fc) fc.innerHTML = `<div class="forecast-item" style="grid-column:1/-1"><div class="f-day">暫時無法取得天氣預報，請稍後再試</div></div>`;
    const wi = $("#weatherIcon"); if (wi) wi.innerHTML = WEATHER_ICON(-1);
  }finally{
    clearTimeout(timer);
  }
}

/* Countdown */
function renderCountdown(){
  const cd = (state.site && state.site.countdown) || {};
  const card = $("#countdownCard");
  if (!card) return;
  clearInterval(window.__cdTimer);
  if (!cd.enabled || !cd.target || isNaN(new Date(cd.target).getTime())){
    card.classList.add("hidden");
    return;
  }
  card.classList.remove("hidden");
  const note = $("#countdownNote"); if (note) note.textContent = cd.label || "";
  const target = new Date(cd.target).getTime();
  const tick = () => {
    const diff = Math.max(0, target - Date.now());
    const s = Math.floor(diff/1000);
    const set = (id, v) => { const el = $(id); if (el) el.textContent = String(v).padStart(2,"0"); };
    set("#cdDays", Math.floor(s/86400));
    set("#cdHours", Math.floor((s%86400)/3600));
    set("#cdMins", Math.floor((s%3600)/60));
    set("#cdSecs", s%60);
  };
  tick();
  window.__cdTimer = setInterval(tick, 1000);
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


function renderNotifBadge(){ const b=document.getElementById('notifBadge'); if(!b) return; const n=(state.me?.notifications||[]).filter(x=>!x.read).length; b.textContent=n>99?'99+':String(n); b.classList.toggle('hidden', n<=0); }
function showMaintenance(on){
  const el=document.getElementById('maintenanceOverlay');
  if(!el) return;
  const admin=isAdmin();
  const closed = !!on && !admin;
  el.classList.toggle('hidden', !closed);
  if(closed) document.body.classList.add('maintenance-on'); else document.body.classList.remove('maintenance-on');
  const t=document.getElementById('maintenanceReasonText');
  if(t) t.textContent = (state.site&&state.site.siteClosedReason)||'網站維護中，請稍後再試。';
  // Independent maintenance page toggle
  const mv=document.getElementById('maintenance-view');
  if(mv){ mv.classList.toggle('hidden', !closed); }
  if(!closed && admin===false){ setNotice('站點已開放。'); }
}

function renderNotifications(){ const box=document.getElementById('notificationsList'); if(!box) return; const items=(state.me?.notifications||[]); if(!items.length){ box.innerHTML='<div class="empty">目前沒有通知。</div>'; return; } box.innerHTML=items.map(n=>'<div class="card notif-item '+(n.read?'':'unread')+'"><div class="row between"><strong>'+esc(n.title||'通知')+'</strong><span class="muted small">'+fmtTime(n.ts)+'</span></div><p class="sub">'+esc(n.body||'')+'</p>'+(n.reason?'<p class="muted small">原因：'+esc(n.reason)+'</p>':'')+'<div class="row gap8"><button class="ghost-btn" data-read-notif="'+esc(n.id)+'">標示已讀</button></div></div>').join(''); box.querySelectorAll('[data-read-notif]').forEach(btn=>btn.onclick=async()=>{ try{ await api('markNotifRead',{id:btn.dataset.readNotif}); await sync(); }catch(e){ setNotice(e.message);} }); }

function renderSupportView(){
  const box=document.getElementById('supportMsgList');
  const hint=document.getElementById('supportHint');
  if(!box) return;
  if(!state.me){ box.innerHTML='<div class="empty">請先登入後再使用客服。</div>'; if(hint) hint.textContent=''; return; }
  const msgs = (state.mySupport && Array.isArray(state.mySupport.messages)) ? state.mySupport.messages : [];
  if(!msgs.length){ box.innerHTML='<div class="empty">還沒有客服訊息，直接輸入問題即可。</div>'; }
  else {
    box.innerHTML = msgs.map(m=>'<div class="msg '+(m.from==='me'?'mine':'theirs')+'"><div class="msg-name">'+esc(m.from==='me'?(state.me.name||'我'):'客服/管理員')+'</div><div class="msg-text">'+esc(m.text||'')+'</div><div class="msg-time">'+fmtTime(m.ts)+'</div></div>').join('');
    box.scrollTop = box.scrollHeight;
  }
  if(hint) hint.textContent='';
}
function renderApplyView(){
  const st=document.getElementById('applyTesterStatus');
  if(!st) return;
  const a = state.myTesterApplication;
  if(!state.me){ st.textContent='請先登入。'; return; }
  if(!a) st.textContent='尚未申請測試員。';
  else st.textContent = '目前狀態：' + ({pending:'審核中',approved:'已通過',rejected:'未通過'}[a.status]||a.status) + (a.note?('｜備註：'+a.note):'');
}
function renderShop(){ const box=document.getElementById('shopList'); if(!box) return; const items=state.shopCatalog||[]; const owned=new Set((state.me&&state.me.inventory)||[]); if(!items.length){ box.innerHTML='<div class="empty">商店目前沒有商品。</div>'; return; } box.innerHTML=items.map(it=>{ const has=owned.has(it.id); const canClaim = !has && (it.freeUntil?Date.now()<Number(it.freeUntil):true); const limit = it.freeUntil?('限時免費至 '+new Date(it.freeUntil).toLocaleDateString('zh-TW')):'免費'; return '<div class="card shop-item"><div class="row between"><div><strong>'+esc(it.name)+'</strong><p class="muted small">'+esc(it.desc||'')+'</p></div><span class="pill">'+esc(limit)+'</span></div><div class="shop-preview '+(it.type==='frame'?'frame-preview':'effect-preview')+'" data-preview="'+esc(it.id)+'">'+(it.type==='frame'?'<span class="avatar-sample">你</span>':'<span class="bio-sample">簡介特效預覽文字</span>')+'</div><div class="row gap8"><button class="action-primary small" data-claim-shop="'+esc(it.id)+'" '+(!canClaim?'disabled':'')+'>'+(has?'已擁有':(canClaim?'免費領取':'已結束'))+'</button></div></div>'; }).join(''); box.querySelectorAll('[data-claim-shop]').forEach(btn=>btn.onclick=async()=>{ try{ btn.disabled=true; await api('claimShopItem',{itemId:btn.dataset.claimShop}); setNotice('已領取'); await sync(); }catch(e){ setNotice(e.message); btn.disabled=false; } }); }
function renderAnnouncements(){
  const box = $("#announceList");
  const list = state.announcements||[];
  box.innerHTML = list.length ? list.map(a=>`
    <article class="card">
      <p class="card-title">${esc(a.title)}</p>
      <p class="card-meta">${esc(fmtDate(a.ts))} · ${esc(a.authorName||"管理員")}</p>
      ${a.image?'<div class="post-media" style="margin:10px 0"><img src="'+esc(a.image)+'" alt="公告圖片" loading="lazy"></div>':''}
      ${a.body?'<p class="card-body">'+esc(a.body)+'</p>':''}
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
  const iconUserPlus = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="3.5"/><path d="M20 8v6M17 11h6"/></svg>';
  const iconUserCheck = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="3.5"/><path d="m17 11 2 2 4-4"/></svg>';
  const iconMsg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
  const iconFlag = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 22V4"/><path d="M5 4h11l-1 4 4 2-4 2 1 4H5"/></svg>';
  box.innerHTML = list.length ? '<div class="member-fb">' + list.map(m=>{
    const cover = m.banner ? ' style="background-image:url('+JSON.stringify(esc(m.banner))+')"':'';
    const st = m.friendStatus || (m.friend ? 'friends' : 'none');
    const friendLabel = st==='friends' ? '已是好友（點擊移除）' : (st==='pending_out' ? '已送出申請' : (st==='pending_in' ? '對方已申請（點擊接受）' : '加好友'));
    const friendIcon = (st==='friends'||st==='pending_in') ? iconUserCheck : iconUserPlus;
    const friendClass = st==='friends' ? 'active' : (st==='pending_out' ? '' : 'primary');
    return `
    <div class="card member-card" data-member-card="${esc(m.id)}">
      <div class="member-cover"${cover}></div>
      <div class="member-card-body">
        ${avatarEl(m,"big")}
        <div class="member-info">
          <p class="member-name">${esc(m.name||"成員")}</p>
          <p class="member-meta"><span>UID ${esc(m.uid||"—")}</span><span>·</span><span>${esc(m.location||"未知")}</span><span>·</span><span class="pill" style="padding:2px 8px;font-size:11px">${esc(roleLabel(m.role))}</span></p>
          ${st==='pending_out'?'<p class="muted small">好友申請待對方同意</p>':''}
          ${st==='pending_in'?'<p class="muted small">對方向你送出好友申請</p>':''}
        </div>
        <div class="member-actions">
          ${me && me.id!==m.id ? `
            <button class="icon-action ${friendClass}" data-add-friend="${esc(m.id)}" title="${esc(friendLabel)}" aria-label="${esc(friendLabel)}">${friendIcon}</button>
            <button class="icon-action" data-dm="${esc(m.id)}" title="私訊" aria-label="私訊">${iconMsg}</button>
            <button class="icon-action" data-report-user="${esc(m.id)}" title="檢舉" aria-label="檢舉">${iconFlag}</button>
          ` : (me ? '<span class="pill">我的檔案</span>' : '<button class="action-primary small" type="button" data-member-login>登入後互動</button>')}
        </div>
      </div>
    </div>`;
  }).join("") + '</div>' : `<div class="empty">找不到成員。</div>`;
  $$("[data-add-friend]", box).forEach(btn=>btn.onclick=(e)=>{ e.stopPropagation(); toggleFriend(btn.dataset.addFriend); });
  $$("[data-dm]", box).forEach(btn=>btn.onclick=(e)=>{ e.stopPropagation(); startDirect(btn.dataset.dm); });
  $$("[data-report-user]", box).forEach(btn=>btn.onclick=(e)=>{ e.stopPropagation(); reportTarget("user", btn.dataset.reportUser); });
  $$("[data-member-login]", box).forEach(btn=>btn.onclick=(e)=>{ e.stopPropagation(); openAuth(); });
  $$("[data-member-card]", box).forEach(card=>card.onclick=()=>openMemberDetail(card.dataset.memberCard));
}

function openMemberDetail(userId){
  const m = (state.members||[]).find(x=>x.id===userId);
  if(!m) return;
  const me = state.me;
  const st = m.friendStatus || (m.friend?'friends':'none');
  const friendLabel = st==='friends' ? '移除好友' : (st==='pending_out' ? '已送出申請' : (st==='pending_in' ? '接受好友申請' : '加好友'));
  const canAct = me && me.id !== m.id;
  showModal(esc(m.name||'成員'), '', `
    <div style="display:flex;gap:12px;align-items:center">
      ${avatarEl(m,'big')}
      <div><div style="font-weight:900;font-size:1.1rem">${esc(m.name||'成員')}</div><div class="muted small">UID ${esc(m.uid||'—')}</div><div class="muted small">${esc(roleLabel(m.role))}</div></div>
    </div>
    <div class="card" style="margin-top:12px"><p class="muted small">所在地</p><p>${esc(m.location||'未知')}</p><p class="muted small" style="margin-top:8px">簡介</p><p>${esc(m.bio||'（未填寫）')}</p></div>
    <div class="row gap8" style="margin-top:12px;flex-wrap:wrap">
      ${canAct?'<button class="action-primary small" id="mdFriend">'+esc(friendLabel)+'</button>':''}
      ${canAct?'<button class="action-plain small" id="mdMsg">私訊</button>':''}
      ${canAct?'<button class="action-plain small" id="mdBlock">封鎖</button>':''}
      ${canAct?'<button class="action-plain small" id="mdReport">檢舉</button>':''}
    </div>
  `);
  if(canAct){
    const f=document.getElementById('mdFriend'); if(f) f.onclick=async()=>{ await toggleFriend(m.id); closeModal(); };
    const dm=document.getElementById('mdMsg'); if(dm) dm.onclick=()=>{ closeModal(); startDirect(m.id); };
    const bl=document.getElementById('mdBlock'); if(bl) bl.onclick=async()=>{ try{ await api('blockUser',{userId:m.id}); setNotice('已封鎖此使用者'); closeModal(); await sync(); }catch(e){ setNotice(e.message); } };
    const rp=document.getElementById('mdReport'); if(rp) rp.onclick=()=>{ closeModal(); reportTarget('user', m.id); };
  }
}

function renderBoard(){
  const q = ($("#boardSearch").value||"").trim().toLowerCase();
  const box = $("#postList");
  // 審核通過前不會顯示在聊天版介面（管理員在管理面板審核）
  let list = (state.posts||[]).filter(p=>p.status==="approved");
  // compute stable numbering by approved posts in chronological order
  const allApproved = (state.posts||[]).filter(p=>p.status==="approved").slice().sort((a,b)=>(a.ts||0)-(b.ts||0));
  const noMap = new Map(); allApproved.forEach((p,i)=>noMap.set(p.id, i+1));
  if (q) list = list.filter(p => (p.title||"").toLowerCase().includes(q) || (p.body||"").toLowerCase().includes(q) || (p.tags||[]).join(" ").toLowerCase().includes(q) || String(noMap.get(p.id)||"").includes(q));
  const emptyEl = $("#emptyBoard");
  if (emptyEl) {
    emptyEl.classList.toggle("hidden", list.length>0);
    emptyEl.textContent = q ? "找不到符合的貼文，試試其他關鍵字。" : "目前還沒有貼文，登入後可以發第一篇。";
  }
  if (!list.length) { box.innerHTML = ""; return; }
  box.innerHTML = list.map(p=>{
    const open = state.openComments.includes(p.id);
    const draft = state.commentDrafts[p.id] || "";
    const comments = p.comments || [];
    const statusPill = p.status!=="approved" ? ` <span class="pill">${esc(p.status==="pending"?"審核中":"未通過")}</span>` : "";
    const no = noMap.get(p.id);
    const displayName = (p.anonymous === false && p.authorName) ? p.authorName : "匿名用戶";
    const avatarChar = (p.anonymous === false && p.authorName) ? (p.authorName[0]||"用") : "匿";
    return `
    <article class="card post-card" data-post-id="${esc(p.id)}">
      <div class="card-row">
        <div class="avatar small ${p.anonymous===false?'':'anon-avatar'}" aria-hidden="true">${esc(avatarChar)}</div>
        <div style="flex:1;min-width:0">
          <p class="card-title">${no?'<span class="post-no">#'+no+'</span> ':''}${esc(p.title)} ${statusPill}</p>
          <p class="card-meta">${esc(displayName)} · ${esc(fmtTime(p.ts))} ${p.mine? " · 我的貼文":""}</p>
        </div>
      </div>
      <p class="card-body">${esc(p.body)}</p>
      ${(p.media&&p.media.length)?`<div class="post-media">${p.media.map(m=> m.type==="video" ? `<video src="${esc(m.url)}" controls playsinline preload="metadata"></video>` : `<img src="${esc(m.url)}" alt="貼文圖片" loading="lazy" decoding="async">`).join("")}</div>`:""}
      ${(p.tags&&p.tags.length)?`<div class="badge-row">${p.tags.map(t=>`<span class="badge">#${esc(t)}</span>`).join("")}</div>`:""}
      ${p.status==="rejected" && p.reason ? `<p class="card-meta danger">未通過原因：${esc(p.reason)}</p>`:""}
      <div class="post-actions">
        <button class="chip-btn ${p.liked?"active":""}" data-like="${esc(p.id)}" type="button" aria-pressed="${p.liked?"true":"false"}">${IC.like}<span>讚 ${p.likes||0}</span></button>
        <button class="chip-btn ${p.fav?"active":""}" data-fav="${esc(p.id)}" type="button" aria-pressed="${p.fav?"true":"false"}">${IC.fav}<span>${p.fav?"已收藏":"收藏"}</span></button>
        <button class="chip-btn ${open?"active":""}" data-comment-toggle="${esc(p.id)}" type="button" aria-expanded="${open?"true":"false"}">${IC.comment}<span>留言 ${comments.length}</span></button>
        <button class="chip-btn" data-report-post="${esc(p.id)}" type="button">${IC.flag}<span>檢舉</span></button>
        ${p.canDelete?`<button class="chip-btn danger" data-del-post="${esc(p.id)}" type="button">${IC.trash}<span>刪除</span></button>`:""}
      </div>
      <div id="comments-${esc(p.id)}" class="comment-box ${open?"":"hidden"}">
        ${comments.length ? comments.map(c=>`
          <div class="comment-item">
            <div class="comment-head"><span class="comment-name">匿名用戶${c.mine?"（我）":""}</span><span class="comment-time">${esc(fmtTime(c.ts))}</span></div>
            <p class="comment-text">${esc(c.text)}</p>
            ${c.canDelete?`<button class="mini-btn" data-del-comment-post="${esc(p.id)}" data-comment-id="${esc(c.id)}" type="button">刪除</button>`:""}
          </div>`).join("") : `<p class="card-meta">還沒有留言，來說第一句吧。</p>`}
        <div class="comment-form">
          <input class="field-input comment-input" data-comment-for="${esc(p.id)}" value="${esc(draft)}" maxlength="300" placeholder="寫下你的留言…" aria-label="留言內容">
          <button class="action-primary small" data-send-comment="${esc(p.id)}" type="button">送出</button>
        </div>
      </div>
    </article>`;
  }).join("");
  $$("[data-like]", box).forEach(b=>b.onclick=()=>toggleLike(b.dataset.like));
  $$("[data-fav]", box).forEach(b=>b.onclick=()=>toggleFav(b.dataset.fav));
  $$("[data-del-post]", box).forEach(b=>b.onclick=()=>deletePost(b.dataset.delPost));
  $$("[data-report-post]", box).forEach(b=>b.onclick=()=>reportTarget("post", b.dataset.reportPost));
  $$("[data-comment-toggle]", box).forEach(b=>b.onclick=()=>{
    const id=b.dataset.commentToggle;
    const i=state.openComments.indexOf(id);
    if(i>=0) state.openComments.splice(i,1); else state.openComments.push(id);
    renderBoard();
    if(i<0){ const inp=box.querySelector(`.comment-input[data-comment-for="${id.replace(/"/g, '\\"')}"]`); if(inp) inp.focus(); }
  });
  $$("[data-send-comment]", box).forEach(b=>b.onclick=()=>sendComment(b.dataset.sendComment));
  $$("[data-del-comment-post]", box).forEach(b=>b.onclick=()=>deleteComment(b.dataset.delCommentPost, b.dataset.commentId));
  $$(".comment-input", box).forEach(inp=>{
    inp.addEventListener("input", ()=>{ state.commentDrafts[inp.dataset.commentFor] = inp.value; });
    inp.addEventListener("keydown", (e)=>{ if(e.key==="Enter" && !e.isComposing){ e.preventDefault(); sendComment(inp.dataset.commentFor); } });
  });
}

function renderPlaces(){
  const box = $("#placesList");
  const list = (state.places||[]).filter(p=>p.status==="approved" || p.mine || isAdmin());
  box.innerHTML = list.length ? list.map(p=>{
    const reviews = (p.comments||[]).slice(-3).reverse();
    const count = p.ratingCount || (p.comments||[]).length;
    return `
    <article class="card place-card">
      ${p.cover ? `<img class="place-cover" src="${esc(p.cover)}" alt="${esc(p.name)} 封面" loading="lazy" decoding="async">` : `<div class="place-cover" aria-hidden="true"><span>${esc((p.name||"景").slice(0,1))}</span></div>`}
      <p class="card-title">${esc(p.name)} ${p.status!=="approved"?`<span class="pill">${esc(p.status==="pending"?"審核中":"未通過")}</span>`:""}</p>
      <p class="card-meta">${count ? `${esc(String(p.rating || 0))} / 5 分 · ${esc(String(count))} 則評價` : "還沒有評價"}</p>
      <p class="card-body">${esc(p.desc)}</p>
      ${p.status==="rejected" && p.reason ? `<p class="card-meta danger">未通過原因：${esc(p.reason)}</p>`:""}
      ${reviews.length ? `<div class="review-list">${reviews.map(c=>`<div class="review-item"><p class="review-head"><strong>${esc(c.name||"成員")}</strong> · ${esc(String(c.rating||0))} 分</p><p class="review-text">${esc(c.text||"")}</p></div>`).join("")}</div>`:""}
      <div class="place-actions">
        ${p.mapUrl?`<a class="action-plain small btn-icon" href="${esc(p.mapUrl)}" target="_blank" rel="noopener">${IC.map}<span>Google 地圖</span></a>`:""}
        <button class="action-plain small btn-icon" data-place-review="${esc(p.id)}" type="button">${IC.star}<span>評價</span></button>
        <button class="action-plain small btn-icon" data-report-place="${esc(p.id)}" type="button">${IC.flag}<span>檢舉</span></button>
      </div>
    </article>`;
  }).join("") : `<div class="empty">目前沒有景點，登入後可以新增第一個汐止景點。</div>`;
  $$("[data-place-review]", box).forEach(b=>b.onclick=()=>openPlaceReview(b.dataset.placeReview));
  $$("[data-report-place]", box).forEach(b=>b.onclick=()=>reportTarget("place", b.dataset.reportPlace));
}

function renderChatList(){
  const box = $("#chatList");
  const me = state.me;
  const iconChat = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
  const iconMegaphone = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11v2a1 1 0 0 0 1 1h2l4 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M14 8.5a5 5 0 0 1 0 7M17 6a8.5 8.5 0 0 1 0 12"/></svg>';
  const iconGroup = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>';
  if (!me) {
    box.innerHTML = `<div class="card chat-login">
      <div class="card-row">
        <div class="avatar small">聊</div>
        <div>
          <p class="card-title">登入後開始聊天</p>
          <p class="card-meta">官方群組、好友私訊與自建群組，都要先登入才能使用。</p>
        </div>
      </div>
      <button class="action-primary small" id="chatLoginBtn" type="button" style="margin-top:12px">登入 / 註冊</button>
    </div>`;
    const lb = $("#chatLoginBtn"); if (lb) lb.onclick = openAuth;
    return;
  }
  const lastOf = r => {
    const m = (r.messages||[]).slice(-1)[0];
    if (!m) return "";
    const who = m.mine ? "你" : (m.name || "成員");
    const body = m.unsent ? "已收回訊息" : (m.text || (m.media ? "[媒體]" : "新訊息"));
    return who + "：" + body;
  };
  const official = Object.values(state.chats.official||{});
  const groups = (state.chats.groups||[]).filter(g=>!g.hidden);
  const directs = state.chats.directs||[];
  const items = [];
  official.forEach(r=>items.push({kind:"official", id:r.id, name:r.name, desc:r.desc, last:lastOf(r), muted:r.muted, icon:iconMegaphone}));
  groups.forEach(g=>items.push({kind:"group", id:g.id, name:g.name, desc:g.desc||"群組", last:lastOf(g), muted:g.muted, icon:iconGroup}));
  directs.forEach(d=>items.push({kind:"direct", id:d.id, name:d.name, desc:d.request&&d.requestAction==="pending"?"陌生訊息請求":"私訊", last:lastOf(d), muted:d.muted, icon:iconChat, avatar:d.avatar||"", request:d.request&&d.requestAction==="pending"}));
  const label = k => k==="official"?"官方群組":k==="group"?"群組":"私訊";
  box.innerHTML = items.length ? items.map(it=>`
    <button class="card chat-item" data-open-chat="${it.kind}:${esc(it.id)}" type="button">
      <span class="chat-avatar ${it.kind}" aria-hidden="true">${it.kind==="direct" && it.avatar ? `<img src="${esc(it.avatar)}" alt="">` : it.icon}</span>
      <span class="chat-item-main">
        <span class="chat-item-top"><strong>${esc(it.name)}</strong><span class="pill">${it.request?'訊息請求':label(it.kind)}</span></span>
        <span class="chat-item-last">${esc(it.last || it.desc || "")}</span>
      </span>
      ${it.muted ? '<span class="chat-muted" title="已關閉通知">靜音</span>' : ""}
    </button>`).join("") : `<div class="empty">目前沒有聊天室。</div>`;
  $$("[data-open-chat]", box).forEach(b=>b.onclick=()=>{
    const [scope,id]=b.dataset.openChat.split(":");
    openChat(scope,id);
  });
}

function openChat(scope,id){
  if(!requireAuth()) return;
  state.currentChat = {scope,id};
  state.chatSearch = "";
  state.chatReply = null;
  state._chatSig = "";
  setChatReply(null);
  showView("chatRoomView");
  renderChatRoom(true);
}
function currentRoom(){
  const c = state.currentChat; if(!c) return null;
  if(c.scope==="official") return state.chats.official[c.id];
  if(c.scope==="group") return (state.chats.groups||[]).find(g=>g.id===c.id);
  if(c.scope==="direct") return (state.chats.directs||[]).find(d=>d.id===c.id);
  return null;
}
function renderChatRoom(force=false){
  const room = currentRoom();
  const list = $("#messageList");
  if(!room){
    $("#chatRoomTitle").textContent = "聊天室";
    $("#chatRoomSub").textContent = "";
    list.innerHTML = `<div class="empty">找不到聊天室，請返回聊天列表。</div>`;
    state._chatSig = "";
    return;
  }
  const scopeLabel = state.currentChat.scope==="official" ? "官方群組" : (state.currentChat.scope==="group" ? "群組" : "私訊");
  $("#chatRoomTitle").textContent = room.name || "聊天室";
  const isRequest = state.currentChat.scope==="direct" && room.request && room.requestAction==="pending";
  const iAmRequester = isRequest && room.requestBy === (state.me&&state.me.id);
  $("#chatRoomSub").textContent = scopeLabel + (room.muted ? " · 已關閉通知" : "") + (isRequest ? " · 陌生訊息請求" : " · 點訊息可回覆、收回或檢舉");
  const q = (state.chatSearch||"").trim().toLowerCase();
  const all = room.messages || [];
  const msgs = q ? all.filter(m => (m.text||"").toLowerCase().includes(q) || (m.name||"").toLowerCase().includes(q)) : all;
  const sig = JSON.stringify([state.currentChat.scope, state.currentChat.id, q, room.name||"",
    msgs.map(m=>[m.id, !!m.unsent, m.text||"", (m.media&&m.media.url)||"", (m.replyTo&&m.replyTo.text)||"", !!m.mine])]);
  if (!force && sig === state._chatSig) return;
  const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 120;
  const first = !list.dataset.ready;
  const prevScroll = list.scrollTop;
  state._chatSig = sig;
  const reqBanner = isRequest ? `<div class="card" style="margin-bottom:10px"><p class="card-title">陌生訊息請求</p><p class="card-meta">${iAmRequester?'你已送出訊息請求，需等待對方接受後才能傳訊息。':'對方傳來陌生訊息請求，你可以接受或拒絕。'}</p>${!iAmRequester?'<div style="display:flex;gap:8px;margin-top:10px"><button class="action-primary small" id="acceptMsgReqBtn" type="button">接受</button><button class="action-plain small" id="rejectMsgReqBtn" type="button">拒絕</button></div>':''}</div>` : "";
  const searchInfo = (q ? `<div class="chat-search-info"><span>搜尋「${esc(state.chatSearch)}」：${msgs.length} 則</span><button type="button" class="mini-btn" data-clear-chat-search>清除搜尋</button></div>` : "") + reqBanner;
  const body = msgs.length ? msgs.map(m=>{
    const media = m.media && m.media.url ? (m.media.type==="video" ? `<video src="${esc(m.media.url)}" controls playsinline class="msg-media"></video>` : `<img src="${esc(m.media.url)}" alt="聊天室圖片" loading="lazy" class="msg-media">`) : "";
    const reply = m.replyTo ? `<div class="msg-reply">回覆 ${esc(m.replyTo.name||"")}：${esc(m.replyTo.text||"")}</div>` : "";
    return `
    <div class="msg ${m.mine?"mine":""}${m.unsent?" unsent":""}" data-msg-id="${esc(m.id)}">
      <div class="msg-actions">
        <button type="button" data-msg-reply="${esc(m.id)}">回覆</button>
        ${m.unsent ? "" : '<button type="button" data-msg-copy="' + esc(m.id) + '">複製</button>'}
        ${m.mine && !m.unsent ? `<button type="button" data-msg-unsend="${esc(m.id)}" class="danger-text">收回</button>`:""}
        ${!m.mine ? `<button type="button" data-msg-report="${esc(m.id)}">檢舉</button>`:""}
      </div>
      ${!m.mine?`<div class="msg-name">${esc(m.name||"成員")}</div>`:""}
      ${reply}
      ${m.text?`<div class="msg-text">${esc(m.text)}</div>`:""}
      ${media}
      <div class="msg-time">${esc(fmtTime(m.ts))}${m.mine?" · 已送出":""}</div>
    </div>`;
  }).join("") : `<div class="empty">${q?"找不到符合的訊息。":"還沒有訊息，傳第一則訊息開始聊天吧。"}</div>`;
  list.innerHTML = searchInfo + body;
  list.dataset.ready = "1";
  // 優化訊息間距，避免擁擠
  var msgs = list.querySelectorAll('.msg');
  msgs.forEach(function(m){ m.style.marginBottom = "8px"; m.style.paddingBottom = "8px"; });
  if (nearBottom || first) list.scrollTop = list.scrollHeight; else list.scrollTop = prevScroll;
  const acc=document.getElementById('acceptMsgReqBtn'); if(acc) acc.onclick=async()=>{ try{ await api('respondMessageRequest',{directId:room.id,accept:true}); setNotice('已接受訊息請求'); await sync(); renderChatRoom(true);}catch(e){setNotice(e.message);} };
  const rej=document.getElementById('rejectMsgReqBtn'); if(rej) rej.onclick=async()=>{ try{ await api('respondMessageRequest',{directId:room.id,accept:false}); setNotice('已拒絕訊息請求'); await sync(); renderChatRoom(true);}catch(e){setNotice(e.message);} };
  const chatInput=$("#chatInput"); const chatSend=$("#chatSendBtn");
  if(isRequest){
    if(chatInput){ chatInput.disabled=true; chatInput.placeholder = iAmRequester ? '等待對方接受訊息請求...' : '請先接受或拒絕訊息請求'; }
    if(chatSend) chatSend.disabled=true;
  } else {
    if(chatInput){ chatInput.disabled=false; chatInput.placeholder='輸入訊息'; }
    if(chatSend) chatSend.disabled=false;
  }
  // 使用者開始輸入文字時更新時間戳，讓 sync() 可在安全範圍內執行
  if (chatInput) {
    chatInput.oninput = () => { lastInputTime = Date.now(); };
    chatInput.onkeydown = () => { lastInputTime = Date.now(); };
    // 調低輸入框高度，改善聊天室視覺
    chatInput.style.height = "36px";
    chatInput.style.fontSize = "14px";
    chatInput.style.padding = "6px 10px";
  }
  // 調整發送按鈕大小與間距，配合較矮的輸入框
  if (chatSend) {
    chatSend.style.height = "36px";
    chatSend.style.width = "36px";
    chatSend.style.fontSize = "16px";
  }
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
  list.onclick = (e)=>{
    if (e.target.closest("[data-clear-chat-search]")) { state.chatSearch=""; renderChatRoom(true); return; }
    if(!e.target.closest('.msg')) $$(".msg.show-actions", list).forEach(x=>x.classList.remove("show-actions"));
  };
  $$("[data-msg-reply]", list).forEach(btn=>btn.onclick=(e)=>{ e.stopPropagation(); const id=btn.dataset.msgReply; const m=(room.messages||[]).find(x=>x.id===id); if(m) setChatReply(m); });
  $$("[data-msg-copy]", list).forEach(btn=>btn.onclick=async(e)=>{ e.stopPropagation(); const id=btn.dataset.msgCopy; const m=(room.messages||[]).find(x=>x.id===id); if(!m) return; try{ await navigator.clipboard.writeText(m.text||""); setNotice("已複製訊息。"); }catch{ window.prompt("複製訊息", m.text||""); } });
  $$("[data-msg-unsend]", list).forEach(btn=>btn.onclick=async(e)=>{ e.stopPropagation(); await unsendChatMsg(btn.dataset.msgUnsend); });
  $$("[data-msg-report]", list).forEach(btn=>btn.onclick=(e)=>{ e.stopPropagation(); const c=state.currentChat; reportTarget("chat_message", `${c.scope}:${c.id}:${btn.dataset.msgReport}`); });
}

function renderProfilePanels(){
  const me = state.me;
  if (!me) {
    const guest = '<div class="empty">請先登入，即可查看自己的貼文、按讚、收藏與歷史紀錄。</div>';
    ["#myPosts", "#myLikes", "#myFavs", "#myHistory"].forEach(sel => { const el = $(sel); if (el) el.innerHTML = guest; });
    return;
  }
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
  return state.myTesterApplication || null;
}
function applyTester(){
  if(!requireAuth()) return;
  const cur = myTesterApplication();
  if (cur && cur.status === "pending") { setNotice("你已送出申請，請等待管理員審核。"); return; }
  showModal("申請測試員","通過後即可使用遊戲區。",`
    <label class="field"><span>申請原因（至少 5 字）</span><textarea id="testerReason" maxlength="300" placeholder="例如：想協助測試遊戲流程與回報問題"></textarea></label>
    <button id="submitTesterBtn" class="action-primary full" type="button">送出申請</button>
    <p id="testerMsg" class="status-text"></p>
  `);
  const btn = $("#submitTesterBtn");
  if (btn) btn.onclick = async ()=>{
    const reason = ($("#testerReason")?.value || "").trim();
    const msg = $("#testerMsg");
    if (reason.length < 5) { if (msg) { msg.className="status-text error"; msg.textContent="請輸入至少 5 字的申請原因。"; } return; }
    if (msg) { msg.className="status-text"; msg.textContent="送出中..."; }
    try{
      await api("applyTester",{reason});
      closeModal();
      setNotice("已送出測試員申請，請等待管理員審核。");
      await sync();
  try{
    const sp = new URLSearchParams(location.search||"");
    if(sp.get("reopened")==="1"){
      pushInAppNotification("網站已重新開放","維護已結束，歡迎回來。");
      setNotice("網站已重新開放。");
      sp.delete("reopened");
      const q = sp.toString();
      history.replaceState(null,"", location.pathname + (q?("?"+q):"") + (location.hash||""));
    }
  }catch{}
      if (state.view === "gamesView") renderLeaderboard();
    }catch(e){ if (msg) { msg.className="status-text error"; msg.textContent=e.message || "申請失敗"; } }
  };
}
function renderLeaderboard(){
  const box = $("#leaderboard");
  const gateBox = $("#gamesGate");
  const games = [{k:"chess",n:"西洋棋（簡化）"},{k:"go",n:"五子棋"},{k:"draw",n:"猜詞遊戲"},{k:"connect6",n:"10x10 圈圈叉叉"}];
  const gated = !canUseGames();
  const app = myTesterApplication();
  const gateHtml = gated ? `
    <div class="card tester-gate">
      <div class="gate-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="10" width="16" height="10" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/></svg></div>
      <p class="card-title">遊戲區目前僅限測試員使用</p>
      <p class="card-meta">此區正在測試中。你可以先申請測試員身分，審核通過後即可遊玩下方四款遊戲。</p>
      <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        ${app ? `<span class="pill">${app.status==="pending"?"申請審核中":app.status==="approved"?"已通過，請重新整理或等待同步":"申請未通過，可再申請"}</span>` : ""}
        ${(!app || app.status==="rejected") ? '<button id="applyTesterBtn" class="action-primary small" type="button">申請測試員</button>' : ""}
        ${app && app.status==="rejected" && app.reason ? `<span class="card-meta">上次未通過原因：${esc(app.reason)}</span>` : ""}
      </div>
    </div>` : "";
  if (gateBox) gateBox.innerHTML = gateHtml;
  if (box) box.innerHTML = games.map(g=>{
    const list = state.leaderboard[g.k]||[];
    return `<div class="card"><p class="card-title">${g.n} 排行榜</p>${list.length?`<div class="table-like" style="margin-top:10px">${list.map((x,i)=>`<div class="row-item"><div class="left"><p class="title">#${i+1} ${esc(x.name)}</p></div><span class="pill">${x.score} 分</span></div>`).join("")}</div>`:`<p class="card-meta">還沒有分數。</p>`}</div>`;
  }).join("");
  const applyBtn = $("#applyTesterBtn"); if(applyBtn) applyBtn.onclick = applyTester;
  $$(".game-card[data-game]").forEach(b=>{
    b.classList.toggle("locked", gated);
    b.removeAttribute("disabled");
    if (gated) b.title = "目前僅限測試員使用，點一下查看申請方式";
    else b.removeAttribute("title");
  });
  if(gated){ state.game=null; const gs = $("#gameStage"); if (gs) gs.classList.add("hidden"); }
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
  renderAdminAudit();
}
function renderAdminMembers(){
  const box=$("#adminMembers"); const a=state.admin; if(!a){ box.innerHTML=""; return; }
  const me = state.me||{};
  box.innerHTML = `<div class="table-like">${a.users.map(u=>{
    const banned = u.status==="banned" || (u.bannedUntil && Number(u.bannedUntil)>Date.now());
    return `
    <div class="row-item" data-admin-member="${esc(u.id)}" style="cursor:pointer">
      <div class="left">
        <p class="title">${esc(u.name)} <span class="muted">(${esc(u.uid)})</span> ${banned?'<span class="pill danger">已封禁</span>':''}</p>
        <p class="sub">${esc(u.email||"")} · ${esc(roleLabel(u.role))} · 最後上線 ${esc(u.lastSeen?fmtTime(u.lastSeen):'—')}</p>
      </div>
      <span class="pill">查看/管理</span>
    </div>`;}).join("")}</div>
    <p class="field-hint" style="margin-top:8px">點擊成員可查看 IP/加入時間/最後上線並進行管理操作（不可對擁有者、自己或同級/更高權限操作）。</p>`;
  $$("[data-admin-member]", box).forEach(row=>row.onclick=()=>openAdminMember(row.dataset.adminMember));
}

function openAdminMember(userId){
  const a=state.admin; if(!a) return;
  const u=(a.users||[]).find(x=>x.id===userId); if(!u) return;
  const me=state.me||{};
  const rank = (r)=>({owner:6,developer:5,chief_admin:4,admin:3,tester:2,visitor:1}[r]||0);
  const canManage = me.id!==u.id && u.role!=="owner" && rank(me.role)>rank(u.role) && !(rank(u.role)===rank(me.role));
  const banned = u.status==="banned" || (u.bannedUntil && Number(u.bannedUntil)>Date.now());
  showModal("成員詳細資料", u.name||"成員", `
    <div class="card">
      <p><strong>${esc(u.name||"")}</strong> <span class="muted">(${esc(u.uid||"")})</span></p>
      <p class="sub">Email：${esc(u.email||"")}</p>
      <p class="sub">身分：${esc(roleLabel(u.role))}</p>
      <p class="sub">狀態：${esc(u.status||"active")} ${banned?'<span class="pill danger">封禁中</span>':''}</p>
      <p class="sub">加入時間：${esc(u.createdAt?new Date(u.createdAt).toLocaleString('zh-TW'):'—')}</p>
      <p class="sub">最後上線：${esc(u.lastSeen?new Date(u.lastSeen).toLocaleString('zh-TW'):'—')}</p>
      <p class="sub">IP：${esc(u.lastIp||'—')}</p>
      <p class="sub">所在地：${esc(u.location||'—')}</p>
      ${u.banReason?'<p class="sub danger-text">封禁原因：'+esc(u.banReason)+'</p>':''}
      ${u.appeal?'<p class="sub">申訴：'+esc(u.appeal.text||'')+'（'+esc(u.appeal.status||'pending')+'）</p>':''}
    </div>
    <div class="card" style="margin-top:10px">
      <p class="card-title">身分組</p>
      <div style="display:flex;gap:8px;align-items:center">
        <select id="adminRoleSel" style="flex:1;padding:8px;border-radius:10px;border:1px solid var(--line);background:var(--input-bg)" ${!canManage?'disabled':''}>
          ${["owner","developer","chief_admin","admin","tester","visitor"].map(r=>`<option value="${r}" ${u.role===r?"selected":""}>${roleLabel(r)}</option>`).join("")}
        </select>
        <button class="mini-btn" id="adminRoleSave" type="button" ${!canManage?'disabled':''}>儲存</button>
      </div>
      <p class="field-hint">${canManage?'可調整為低於你權限的身分。':'不可對擁有者/自己/同級或更高權限操作。'}</p>
    </div>
    <div class="card" style="margin-top:10px">
      <p class="card-title">懲處 / 管理</p>
      <label class="field"><span>原因（封禁/移除/處分必填）</span><input id="adminActionReason" maxlength="200" placeholder="請填寫原因"></label>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="mini-btn" id="adminBanBtn" type="button" ${!canManage?'disabled':''}>${banned?'解除封禁':'封禁帳號'}</button>
        <button class="mini-btn danger" id="adminRemoveBtn" type="button" ${!canManage?'disabled':''}>移除帳號</button>
      </div>
      <div class="divider"></div>
      <label class="field"><span>移除內容（貼文ID/留言ID/景點ID/訊息ID）</span><input id="adminContentId" placeholder="輸入目標ID"></label>
      <label class="field"><span>內容類型</span><select id="adminContentType" style="padding:8px;border-radius:10px;border:1px solid var(--line);background:var(--input-bg);width:100%"><option value="post">貼文</option><option value="comment">留言</option><option value="place">景點</option><option value="chat_message">聊天室訊息</option></select></label>
      <button class="mini-btn danger" id="adminDeleteContentBtn" type="button">移除內容並通知</button>
      ${u.appeal && u.appeal.status==='pending' ? '<div class="divider"></div><p class="card-title">申訴處理</p><div style="display:flex;gap:8px"><button class="mini-btn" id="appealApprove" type="button">接受申訴</button><button class="mini-btn danger" id="appealReject" type="button">駁回申訴</button></div>' : ''}
      <p id="adminMemberMsg" class="status-text"></p>
    </div>
  `);
  const msgEl = ()=>document.getElementById('adminMemberMsg');
  const setM=(t,err)=>{ const m=msgEl(); if(m){ m.className='status-text'+(err?' error':''); m.textContent=t; } };
  const saveRole=document.getElementById('adminRoleSave');
  if(saveRole) saveRole.onclick=async()=>{ try{ await api('adminSetRole',{userId:u.id, role:document.getElementById('adminRoleSel').value}); setM('身分已更新'); await sync(); closeModal(); }catch(e){ setM(e.message||'失敗',true); } };
  const banBtn=document.getElementById('adminBanBtn');
  if(banBtn) banBtn.onclick=async()=>{ const reason=(document.getElementById('adminActionReason').value||'').trim(); if(!banned && reason.length<2){ setM('請填寫封禁原因',true); return; } if(!confirm(banned?'確定解除封禁？':'確定封禁此帳號？')) return; try{ await api('adminBanUser',{userId:u.id, banned:!banned, reason}); setNotice(banned?'已解除封禁':'已封禁帳號'); closeModal(); await sync(); }catch(e){ setM(e.message||'失敗',true); } };
  const rmBtn=document.getElementById('adminRemoveBtn');
  if(rmBtn) rmBtn.onclick=async()=>{ const reason=(document.getElementById('adminActionReason').value||'').trim(); if(reason.length<2){ setM('請填寫移除原因',true); return; } if(!confirm('確定移除此帳號？此操作會停用帳號。')) return; try{ await api('adminRemoveUser',{userId:u.id, reason}); setNotice('已移除帳號'); closeModal(); await sync(); }catch(e){ setM(e.message||'失敗',true); } };
  const delContent=document.getElementById('adminDeleteContentBtn');
  if(delContent) delContent.onclick=async()=>{ const reason=(document.getElementById('adminActionReason').value||'').trim(); const targetId=(document.getElementById('adminContentId').value||'').trim(); const targetType=document.getElementById('adminContentType').value; if(!targetId){ setM('請輸入目標ID',true); return; } if(reason.length<2){ setM('請填寫原因',true); return; } try{ await api('adminDeleteContent',{targetType,targetId,reason}); setNotice('已移除內容並通知（若適用）'); closeModal(); await sync(); }catch(e){ setM(e.message||'失敗',true); } };
  const ap=document.getElementById('appealApprove');
  if(ap) ap.onclick=async()=>{ try{ await api('adminRespondAppeal',{userId:u.id, approve:true, note:'申訴通過'}); setNotice('已接受申訴'); closeModal(); await sync(); }catch(e){ setM(e.message||'失敗',true); } };
  const ar=document.getElementById('appealReject');
  if(ar) ar.onclick=async()=>{ const reason=(document.getElementById('adminActionReason').value||'').trim(); try{ await api('adminRespondAppeal',{userId:u.id, approve:false, note:reason||'申訴駁回'}); setNotice('已駁回申訴'); closeModal(); await sync(); }catch(e){ setM(e.message||'失敗',true); } };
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
    <label class="field"><span>公告圖片（可選）</span>
      <div class="upload-tile" id="annUploadTile" role="button" tabindex="0">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.2"/><path d="m21 15-4.5-4.5L6 21"/></svg>
        <span>點擊上傳圖片</span>
        <small>可裁切，審核公告可附圖</small>
      </div>
      <input id="annImage" type="file" accept="image/*" class="hidden-file-input">
      <div id="annPreview" class="upload-preview-list"></div>
    </label>
    <button id="sendAnnBtn" class="action-primary" type="button">發布公告</button>
  </div>`;
  let annImageData = "";
  const tile = document.getElementById('annUploadTile');
  const inp = document.getElementById('annImage');
  const prev = document.getElementById('annPreview');
  const renderPrev = ()=>{ prev.innerHTML = annImageData ? `<div class="upload-preview-item"><img src="${annImageData}" alt="公告圖片預覽"><button type="button" class="upload-remove" id="annRemoveImg">移除</button></div>` : ""; const rm=document.getElementById('annRemoveImg'); if(rm) rm.onclick=()=>{ annImageData=""; if(inp) inp.value=""; renderPrev(); }; };
  if(tile && inp){ tile.onclick=()=>inp.click(); tile.onkeydown=(e)=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); inp.click(); } }; }
  if(inp) inp.onchange=async()=>{
    const f = inp.files && inp.files[0]; if(!f) return;
    try{
      const r = await openCropper(f, {aspect:16/9, title:'裁切公告圖片', outW:1200, outH:675});
      annImageData = (r && r.dataUrl) || "";
      renderPrev();
    }catch(e){ setNotice(e.message||'圖片處理失敗'); }
  };
  $("#sendAnnBtn").onclick = async ()=>{
    try{
      await api("adminAnnounce",{ title: $("#annTitle").value.trim(), body: $("#annBody").value.trim(), image: annImageData });
      $("#annTitle").value=""; $("#annBody").value=""; annImageData=""; if(inp) inp.value=""; renderPrev();
      setNotice("公告已發布。");
      await sync();
    }catch(e){ setNotice(e.message); }
  };
}
function renderAdminReview(){
  const box=$("#adminReview"); const a=state.admin; if(!a){ box.innerHTML=""; return; }
  const posts = a.pendingPosts||[];
  const places = a.pendingPlaces||[];
  const testerApps = (a.testerApplications||[]).slice().sort((x,y)=>(x.status==="pending"?0:1)-(y.status==="pending"?0:1)||y.ts-x.ts);
  box.innerHTML = `
    <div class="card"><p class="card-title">測試員申請</p>${testerApps.length?testerApps.map(t=>`
      <div class="row-item" style="margin-top:8px;align-items:flex-start">
        <div class="left"><p class="title">${esc(t.name||"使用者")}</p><p class="sub">${esc(t.email||"")}</p><p class="sub">原因：${esc(t.reason||"")}</p><p class="sub">狀態：${esc(adminStatusLabel(t.status))}</p></div>
        <div style="display:flex;gap:6px;flex-direction:column">
          ${t.status==="pending"?`<button class="mini-btn" type="button" data-tester-app="${esc(t.id)}" data-approve="1">通過</button><button class="mini-btn" type="button" data-tester-app="${esc(t.id)}" data-approve="0">駁回</button>`:`<span class="pill">${esc(adminStatusLabel(t.status))}</span>`}
        </div>
      </div>`).join(""):`<p class="card-meta">目前沒有測試員申請。</p>`}</div>
    <div class="card" style="margin-top:12px"><p class="card-title">待審核貼文</p>${posts.length?posts.map(p=>`
      <div class="row-item" style="margin-top:8px;align-items:flex-start">
        <div class="left" style="flex:1;min-width:0">
          <p class="title">${esc(p.title)} <span class="pill">${p.anonymous===false?'實名':'匿名'}</span></p>
          <p class="sub">${esc(p.body)}</p>
          <p class="sub">作者ID: ${esc(p.authorUserId)}</p>
          ${(p.media&&p.media.length)?`<div class="post-media" style="margin-top:8px">${p.media.map(m=> m.type==='video'?'<video src="'+esc(m.url)+'" controls playsinline preload="metadata"></video>':'<img src="'+esc(m.url)+'" alt="待審圖片" loading="lazy">').join('')}</div>`:''}
        </div>
        <div style="display:flex;gap:6px;flex-direction:column">
          <button class="mini-btn" data-review-post="${esc(p.id)}" data-approve="1">通過</button>
          <button class="mini-btn" data-review-post="${esc(p.id)}" data-approve="0">不通過</button>
        </div>
      </div>`).join(""):`<p class="card-meta">沒有待審核貼文。</p>`}</div>
    <div class="card" style="margin-top:12px"><p class="card-title">待審核景點</p>${places.length?places.map(p=>`
      <div class="row-item" style="margin-top:8px;align-items:flex-start">
        <div class="left" style="flex:1;min-width:0">
          <p class="title">${esc(p.name)}</p>
          <p class="sub">${esc(p.desc)}</p>
          ${p.mapUrl?'<p class="sub"><a href="'+esc(p.mapUrl)+'" target="_blank" rel="noopener">地圖連結</a></p>':''}
          ${p.cover?'<div class="post-media" style="margin-top:8px"><img src="'+esc(p.cover)+'" alt="景點封面" loading="lazy"></div>':''}
        </div>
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


function renderAdminAudit(){
  const box=$("#adminAudit"); const a=state.admin; if(!a||!box) return;
  const logs = a.audit||[];
  box.innerHTML = '<div class="card"><p class="card-title">稽核日誌</p>'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0">'
    + '<input id="auditQ" placeholder="搜尋操作/人員/目標" style="flex:1;min-width:160px;padding:10px;border-radius:10px;border:1px solid var(--line);background:var(--input-bg)">'
    + '<input id="auditDate" type="date" style="padding:10px;border-radius:10px;border:1px solid var(--line);background:var(--input-bg)">'
    + '<button class="mini-btn" id="auditReloadBtn" type="button">查詢</button></div>'
    + '<div id="auditList">' + (logs.length?logs.slice(0,100).map(l=>'<div class="row-item" style="margin-top:8px;align-items:flex-start"><div class="left"><p class="title">'+esc(l.action||"操作")+' <span class="muted">· '+esc(l.targetType||"")+'</span></p><p class="sub">操作者：'+esc(l.actorName||l.actorUserId||"")+' · '+esc(fmtTime(l.ts))+'</p><p class="sub">目標：'+esc(l.targetId||"")+(l.note?(" · "+esc(l.note)):"")+'</p></div></div>').join(''):'<p class="card-meta">目前沒有日誌。</p>') + '</div></div>';
  const btn=$("#auditReloadBtn");
  if(btn) btn.onclick = async ()=>{
    const q=($("#auditQ")?.value||"").trim();
    const date=($("#auditDate")?.value||"").trim();
    try{
      const res = await api("adminListAudit",{q,date,limit:200});
      const list = res.logs||[];
      const listBox=$("#auditList");
      if(listBox) listBox.innerHTML = list.length?list.map(l=>'<div class="row-item" style="margin-top:8px;align-items:flex-start"><div class="left"><p class="title">'+esc(l.action||"操作")+' <span class="muted">· '+esc(l.targetType||"")+'</span></p><p class="sub">操作者：'+esc(l.actorName||l.actorUserId||"")+' · '+esc(fmtTime(l.ts))+'</p><p class="sub">目標：'+esc(l.targetId||"")+(l.note?(" · "+esc(l.note)):"")+'</p></div></div>').join(''):'<p class="card-meta">找不到符合條件的日誌。</p>';
    }catch(e){ setNotice(e.message||"載入失敗"); }
  };
}
function renderAdminReports(){
  const box=$("#adminReports"); const a=state.admin; if(!a||!box) return;
  const list=a.reports||[];
  box.innerHTML = `<div class="card"><p class="card-title">檢舉審批</p>${list.length?list.map(r=>`
    <div class="row-item" style="margin-top:8px;align-items:flex-start">
      <div class="left">
        <p class="title">${esc(adminTargetLabel(r.targetType))} · ${esc(r.targetId)}</p>
        <p class="sub">檢舉人：${esc(r.reporterName||"成員")} · ${esc(fmtTime(r.ts))}</p>
        <p class="sub">原因：${esc(r.reason||"")}</p>
        <p class="sub">狀態：${esc(adminStatusLabel(r.status))}</p>
      </div>
      <div style="display:flex;gap:6px;flex-direction:column">
        <button class="mini-btn" data-report-action="${esc(r.id)}" data-status="resolved">已處理</button>
        <button class="mini-btn" data-report-action="${esc(r.id)}" data-status="rejected">駁回</button>
        <button class="mini-btn danger" data-report-action="${esc(r.id)}" data-status="removed">移除</button>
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
/* 追蹤是否處於「會造成閃現」的場景 */
let syncInProgress = false;
let lastInputTime = 0;
const INPUT_DEBOUNCE = 1500; // 輸入後 1.5 秒視為「輸入中」

function isInSafeSyncScope(){
  const ae = document.activeElement;
  const inInput = ae && (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA");
  const focused = document.visibilityState === "visible" && (typeof document.hasFocus === "function" ? document.hasFocus() : true);
  const recentlyInputed = (Date.now() - lastInputTime) < INPUT_DEBOUNCE;
  const modalOpen = !!(document.getElementById("modal") && !document.getElementById("modal").classList.contains("hidden"));
  const cropperActive = !!window.__cropCancel; // cropper is active if cancel function exists
  const settingsDetailOpen = !!document.getElementById("settingsDetail");
  const postComposerOpen = !!document.getElementById("postComposerModal");
  const chatInputFocused = ae && ae.id === "chatInput";
  const memberSearchFocused = ae && ae.id === "memberSearch";
  const boardSearchFocused = ae && ae.id === "boardSearch";
  // 若有下列情況其中之一：避免同步，防止閃現/中斷
  // - 正在輸入 且 （視窗未聚焦 或 最近1.5秒有輸入）
  // - 模態視窗開啟
  // - 裁切工具活躍
  // - 設定詳情視窗開啟
  // - 發文/聊天/成員搜尋 中
  return !(focused && !(inInput && recentlyInputed) || modalOpen || cropperActive || settingsDetailOpen || postComposerOpen || chatInputFocused || memberSearchFocused || boardSearchFocused);
}

async function sync(){
  // 避免並發同步
  if (syncInProgress) return;
  syncInProgress = true;

  try{
    const data = await api("sync", {}, "GET");
    // 只有在安全範圍內才應用資料，避免輸入中/彈窗開啟時閃現
    if (isInSafeSyncScope()) {
      applyData(data);
    }
    state._syncedOnce = true;
    if (data.me) maybePromptNotification();
  }catch(e){
    console.warn(e.message);
    if (!state._syncedOnce && navigator.onLine !== false) {
      setNotice("目前無法連線到伺服器，請確認網路後重新整理或稍後再試。");
    }
 }finally{
    syncInProgress = false;
  }
}
function applyData(data){
  const sig = JSON.stringify({
    u:data.updatedAt, me:data.me?.id, role:data.me?.role, n:(data.me?.notifications||[]).length,
    p:(data.posts||[]).length, p0:(data.posts||[])[0]?.id, p0s:(data.posts||[])[0]?.status,
    a:(data.announcements||[]).length, pl:(data.places||[]).length, m:(data.members||[]).length,
    co:Object.keys((data.chats||{}).official||{}).length, cg:(data.chats||{}).groups?.length, cd:((data.chats||{}).directs||(data.chats||{}).direct||[]).length,
    s:data.site?.siteOpen, adm:!!data.admin, admp:(data.admin?.pendingPosts||[]).length
  });
  const same = sig === state._lastSig;
  state._lastSig = sig;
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
  state.myTesterApplication = data.myTesterApplication || null;
  state.shopCatalog = data.shopCatalog || state.shopCatalog || [];
  // 聊天室新訊息通知（略過已靜音、收回、自己送出與正在查看的聊天室）
  const incomingMsgs = [];
  const curChat = state.currentChat;
  const focused = document.visibilityState === "visible" && (typeof document.hasFocus === "function" ? document.hasFocus() : true);
  const collect = (scope, r) => {
    if (!r || r.muted) return;
    if (curChat && curChat.scope === scope && curChat.id === r.id && focused) return;
    (r.messages || []).forEach(m => { if (m && m.id) incomingMsgs.push({ roomName: r.name, m }); });
  };
  const chatData = data.chats || {};
  Object.values(chatData.official || {}).forEach(r => collect("official", r));
  (chatData.groups || []).forEach(r => collect("group", r));
  (chatData.directs || []).forEach(r => collect("direct", r));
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
  renderNotifBadge();
  if (state.site && state.site.siteOpen === false && !isAdmin()) {
    showMaintenance(true);
  } else {
    showMaintenance(false);
  }
  // refresh current view lightweight
  const ae = document.activeElement;
  const typing = !!(ae && (ae.tagName==="INPUT" || ae.tagName==="TEXTAREA" || ae.tagName==="SELECT" || ae.isContentEditable));
  const modalOpen = !!(document.getElementById("modal") && !document.getElementById("modal").classList.contains("hidden"));
  if (same && !modalOpen) return;
  if (modalOpen) return;
  if (state.view==="homeView") renderHomeAnnouncements();
  if (state.view==="membersView" && !(typing && ae && ae.id==="memberSearch")) renderMembers();
  if (state.view==="boardView" && !(typing && (ae && (ae.id==="boardSearch" || (ae.closest && ae.closest("#boardComposer")))))) renderBoard();
  if (state.view==="chatView") renderChatList();
  if (state.view==="chatRoomView") { if (!(typing && ae && ae.id==="chatInput")) renderChatRoom(); }
  if (state.view==="announceView") renderAnnouncements();
  if (state.view==="placesView") renderPlaces();
  if (state.view==="gamesView") renderLeaderboard();
  if (state.view==="adminView" && isAdmin() && !(typing && ae && ae.closest && ae.closest("#adminView"))) renderAdmin();
  if (state.view==="notificationsView") renderNotifications();
  if (state.view==="shopView") renderShop();
  if (state.view==="profileView") renderProfilePanels();
}

async function bridgeSupabaseSession(supabaseSession){
  if (!supabaseSession || !supabaseSession.access_token) throw new Error("Supabase 登入狀態無效。");
  const data = await api("supabaseAuth", { accessToken: supabaseSession.access_token });
  if (data.token) { session = { token: data.token }; saveSession(); _sessionBridged = true; }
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

function friendlyAuthMessage(msg){
  const m = String(msg || "");
  if (/Invalid login credentials/i.test(m)) return "Email 或密碼不正確。";
  if (/Email not confirmed/i.test(m)) return "Email 尚未完成驗證，請先到信箱點擊驗證連結。";
  if (/User already registered/i.test(m)) return "這個 Email 已經註冊過，請直接登入或使用「忘記密碼」。";
  if (/Password should be at least/i.test(m)) return "密碼長度不足，請至少輸入 8 碼。";
  if (/For security purposes|rate limit|Too many requests/i.test(m)) return "嘗試次數過多，請稍後再試。";
  if (/Unable to validate email|invalid format/i.test(m)) return "Email 格式不正確。";
  if (/provider is not enabled|Unsupported provider/i.test(m)) return "這個第三方登入尚未啟用，請改用 Email。";
  return m || "操作失敗，請稍後再試。";
}

async function doLogin(){
  const email=$("#loginEmail").value.trim();
  const password=$("#loginPassword").value;
  const msg=$("#authMsg"); msg.className="status-text"; msg.textContent="登入中...";
  if (!email || !password) { showAuthError("請輸入 Email 與密碼。"); return; }
  try{
    if (!sb) throw new Error("Supabase 尚未初始化。");
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (!data.session) throw new Error("登入失敗，請先完成 Email 驗證。");
    await bridgeSupabaseSession(data.session);
    closeAuth();
    setNotice("登入成功。");
  }catch(e){ showAuthError(friendlyAuthMessage(e.message)); }
}

async function doRegister(){
  const name=$("#regName").value.trim();
  const email=$("#regEmail").value.trim();
  const password=$("#regPassword").value;
  const agree=$("#agreeTerms").checked;
  const msg=$("#authMsg"); msg.className="status-text"; msg.textContent="註冊中...";
  try{
    if (!agree) throw new Error("請先同意隱私權政策與免責條款。");
    if (!name) throw new Error("請輸入暱稱。");
    if (name.length > 20) throw new Error("暱稱最多 20 個字。");
    if (!email) throw new Error("請輸入 Email。");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Email 格式不正確，請檢查後再試。");
    if (password.length < 8) throw new Error("密碼至少 8 碼。");
    if (!sb) throw new Error("Supabase 尚未初始化。");
    const { data, error } = await sb.auth.signUp({
      email,
      password,
      options: {
        data: { name },
        emailRedirectTo: WEB_AUTH_REDIRECT_TO
      }
    });
    if (error) throw error;
    // Email confirmation flow: session may be null until verified
    if (!data.session) {
      msg.className="status-text";
      msg.textContent = "已送出註冊！請到信箱（含垃圾郵件匣）點擊驗證連結，完成後再回到這裡登入。若這個 Email 已註冊過，請改用「登入」或「忘記密碼？」。";
      return;
    }
    await bridgeSupabaseSession(data.session);
    closeAuth();
    setNotice("註冊完成，已登入。");
  }catch(e){ showAuthError(friendlyAuthMessage(e.message)); }
}

async function doForgotPassword(){
  const msg=$("#authMsg");
  if (!sb) { showAuthError("Supabase 尚未初始化。"); return; }
  const send = async (email, m, btn) => {
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { m.className="status-text error"; m.textContent="請輸入有效的 Email。"; return; }
    m.className="status-text"; m.textContent="寄送中...";
    if (btn) btn.disabled = true;
    try{
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: WEB_AUTH_REDIRECT_TO });
      if (error) throw error;
      m.className="status-text";
      m.textContent="已寄出重設密碼信，請到信箱點擊連結，開啟後即可設定新密碼。";
    }catch(e){ m.className="status-text error"; m.textContent=friendlyAuthMessage(e.message); }
    finally { if (btn) btn.disabled = false; }
  };
  const typed = ($("#loginEmail")?.value || "").trim();
  if (typed) { await send(typed, msg, null); return; }
  showModal("忘記密碼","輸入註冊時使用的 Email，我們會寄出重設密碼連結。",`
    <label class="field"><span>Email</span><input id="forgotEmail" type="email" placeholder="name@gmail.com" autocomplete="email"></label>
    <button id="sendResetBtn" class="action-primary full" type="button">寄出重設密碼信</button>
    <p id="forgotMsg" class="status-text"></p>`);
  const btn = $("#sendResetBtn");
  if (btn) btn.onclick = ()=> send(($("#forgotEmail").value||"").trim(), $("#forgotMsg"), btn);
}

function openResetPasswordModal(title){
  showModal(title || "設定新密碼", "設定一組至少 8 碼的新密碼。", `
    <label class="field"><span>新密碼（至少 8 碼）</span><input id="newPass1" type="password" autocomplete="new-password"></label>
    <label class="field"><span>再次輸入新密碼</span><input id="newPass2" type="password" autocomplete="new-password"></label>
    <button id="saveNewPassBtn" class="action-primary full" type="button">儲存新密碼</button>
    <p id="newPassMsg" class="status-text"></p>`);
  const b = $("#saveNewPassBtn"); if (!b) return;
  b.onclick = async ()=>{
    const p1 = $("#newPass1").value, p2 = $("#newPass2").value, m = $("#newPassMsg");
    if (p1.length < 8) { m.className="status-text error"; m.textContent="密碼至少 8 碼。"; return; }
    if (p1 !== p2) { m.className="status-text error"; m.textContent="兩次輸入的密碼不相同。"; return; }
    if (!sb) { m.className="status-text error"; m.textContent="Supabase 尚未初始化。"; return; }
    m.className="status-text"; m.textContent="儲存中...";
    try{
      const { error } = await sb.auth.updateUser({ password: p1 });
      if (error) throw error;
      m.textContent = "新密碼已儲存。";
      setNotice("密碼已更新。");
      setTimeout(closeModal, 900);
    }catch(e){ m.className="status-text error"; m.textContent = friendlyAuthMessage(e.message); }
  };
}

async function doLogout(){
  let out = null;
  try{ out = await api("logout",{}); }catch{}
  try{ if (sb) await sb.auth.signOut(); }catch{}
  session=null; saveSession(); _sessionBridged=false; state.me=null;
  if (out) applyData(out);
  updateMeUI(); showView("homeView"); setNotice("已登出。");
}

function openPostComposer(){
  if(!requireAuth()) return;
  window.__postMediaFiles = window.__postMediaFiles || [];
  window.__postMediaFiles = [];
  showModal("發文到聊天版","發文前請先確認規則。",`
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
    <label class="field"><span>身分顯示</span><select id="postAnonymous"><option value="1" selected>匿名（顯示匿名用戶）</option><option value="0">實名（顯示我的名稱）</option></select></label>
    <label class="field"><span>標籤（可選，用空格分隔）</span><input id="postTags" placeholder="#汐止 #生活"></label>
    <div class="field"><span>照片／影片（最多 4 個，每個 3MB 以內）</span>
      <input id="postMedia" type="file" accept="image/*,video/*" multiple class="hidden">
      <button id="postUploadTileBtn" type="button" class="upload-tile"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9" r="1.2"/><path d="m21 15-4.8-4.8a1 1 0 0 0-1.4 0L5 20"/></svg><span>上傳圖片 / 影片</span><small>點擊選擇，可繼續新增；送出前可預覽與移除</small></button>
      <div id="postMediaPreview" class="media-preview-grid"></div>
    </div>
    <p class="field-hint">圖片可裁切；圖片超過 900KB 會自動壓縮。送出後由管理員審核，審核通過前不會公開顯示。</p>
    <button id="submitPostBtn" class="action-primary full" type="button">送出審核</button>
    <p id="postMsg" class="status-text"></p>
  `);
  const input = $("#postMedia");
  const tile = $("#postUploadTileBtn");
  const preview = $("#postMediaPreview");
  const renderPreviews = ()=>{
    if(!preview) return;
    const files = window.__postMediaFiles || [];
    if(!files.length){ preview.innerHTML=""; return; }
    preview.innerHTML = files.map((f,i)=>{
      const url = f.__previewUrl || (f.__previewUrl = URL.createObjectURL(f));
      const isVid = (f.type||"").startsWith("video/");
      return '<div class="media-preview-item">'+(isVid?'<video src="'+esc(url)+'"></video>':'<img src="'+esc(url)+'" alt="預覽">')+'<button type="button" class="media-remove" data-rm-post-media="'+i+'" aria-label="移除">×</button></div>';
    }).join("");
    preview.querySelectorAll('[data-rm-post-media]').forEach(btn=>btn.onclick=()=>{ const idx=Number(btn.dataset.rmPostMedia); const arr=window.__postMediaFiles||[]; const [rm]=arr.splice(idx,1); if(rm&&rm.__previewUrl){ try{URL.revokeObjectURL(rm.__previewUrl);}catch{} } window.__postMediaFiles=arr; renderPreviews(); });
  };
  if(tile && input) tile.onclick = ()=> input.click();
  if(input) input.onchange = async ()=>{
    const picked = Array.from(input.files||[]);
    input.value = "";
    for(const f of picked){
      if((window.__postMediaFiles||[]).length >= 4){ setNotice("最多 4 個檔案。"); break; }
      let file = f;
      if((file.type||"").startsWith("image/")){
        try{ file = await cropImageFile(file, { title:"裁切圖片", aspect:null, outputWidth:1600, outputHeight:1600, round:false, freeform:true }); }catch(e){ continue; }
      }
      file.__previewUrl = URL.createObjectURL(file);
      window.__postMediaFiles.push(file);
    }
    renderPreviews();
  };
  $("#submitPostBtn").onclick = submitPost;
}
async function submitPost(){
  const acceptedRules = $("#postRuleAgree").checked;
  const title = ($("#postTitle").value||"").trim();
  const body = ($("#postBody").value||"").trim();
  const tags = ($("#postTags").value||"").split(/\s+/).map(s=>s.replace(/^#/, "").trim()).filter(Boolean);
  const anonymous = ($("#postAnonymous")?.value || "1") !== "0";
  const files = Array.from(window.__postMediaFiles || []).slice(0,4);
  const msg=$("#postMsg");
  const fail = (t)=>{ msg.className="status-text error"; msg.textContent=t; };
  if(!acceptedRules) return fail("請先勾選「已了解發文規則」。");
  if(!title) return fail("請輸入標題。");
  if(!body) return fail("請輸入內容。");
  const media = [];
  msg.className="status-text"; msg.textContent="送出中...";
  try{
    let idx = 0;
    for (const f of files) {
      idx++;
      msg.textContent = `上傳中（${idx}/${files.length}）：${f.name || "檔案"}`;
      const url = await uploadFile(f);
      media.push({ type: (f.type||"").startsWith("video/") ? "video" : "image", url, name: f.name || "" });
    }
    msg.textContent = "送出審核中...";
    await api("createPost", {title, body, tags, acceptedRules, media, anonymous});
    closeModal();
    setNotice("已送出審核，通過後會顯示在聊天版。");
    await sync();
    showView("profileView");
  }catch(e){
    if (e && /已取消/.test(e.message || "")) { msg.className="status-text"; msg.textContent="已取消，貼文尚未送出。"; return; }
    fail(e.message || "送出失敗，請稍後再試。");
  }
}

async function toggleLike(postId){ if(!requireAuth()) return; try{ await api("toggleLike",{postId}); await sync(); }catch(e){ setNotice(e.message); } }
async function toggleFav(postId){ if(!requireAuth()) return; try{ await api("toggleFav",{postId}); await sync(); }catch(e){ setNotice(e.message); } }
async function deletePost(postId){ if(!requireAuth()) return; if(!confirm("確定刪除這篇貼文？")) return; try{ await api("deletePost",{postId}); await sync(); }catch(e){ setNotice(e.message); } }
async function sendComment(postId){
  if(!requireAuth()) return;
  const input = $(document.querySelector(`.comment-input[data-comment-for="${String(postId).replace(/"/g, '\\"')}"]`) ? `.comment-input[data-comment-for="${String(postId).replace(/"/g, '\\"')}"]` : `#comment-input-${postId}`);
  const text = (input?.value||"").trim();
  if(!text){ setNotice("請先輸入留言內容。"); return; }
  try{
    await api("addComment",{postId,text});
    state.commentDrafts[postId] = "";
    if(!state.openComments.includes(postId)) state.openComments.push(postId);
    await sync();
    renderBoard();
  }catch(e){ setNotice(e.message || "留言失敗，請稍後再試。"); }
}
async function deleteComment(postId, commentId){
  if(!requireAuth()) return;
  if(!confirm("確定刪除這則留言？")) return;
  try{ await api("deleteComment",{postId,commentId}); await sync(); renderBoard(); }
  catch(e){ setNotice(e.message || "刪除失敗。"); }
}
async function toggleFriend(otherId){
  if(!requireAuth()) return;
  try{
    const res = await api("toggleFriend",{otherId});
    const msg = res.status==="pending_out" ? "已送出好友申請，等待對方同意。" : (res.friend ? "已成為好友。" : "已取消好友/申請。");
    setNotice(msg);
    await sync();
  }catch(e){ setNotice(e.message); }
}
async function startDirect(otherId){
  if(!requireAuth()) return;
  try{
    const res = await api("startDirect",{otherId});
    applyData(res);
    const d = (state.chats.directs||[]).find(x=>x.otherId===otherId);
    if(d) openChat("direct", d.id);
    else { setNotice("找不到私訊聊天室。"); showView("chatView"); }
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
  const ft = String(file.type || "");
  if (!ft.startsWith("image/") && !ft.startsWith("video/")) { setNotice("只支援照片或影片。"); return; }
  if (file.size > MAX_UPLOAD_BYTES) { setNotice("檔案需小於 3MB。"); return; }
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
  showModal("景點評價","分享你的看法，送出後會更新景點評分。",`
    <label class="field"><span>評分</span>
      <select id="placeRating">${[5,4,3,2,1].map(n=>`<option value="${n}">${n} 分${n===5?"（非常推薦）":n===4?"（不錯）":n===3?"（普通）":n===2?"（待加強）":"（不推薦）"}</option>`).join("")}</select>
    </label>
    <label class="field"><span>評語</span><textarea id="placeReviewText" maxlength="300" placeholder="哪裡值得去？有什麼需要注意的？"></textarea></label>
    <button id="submitPlaceReviewBtn" class="action-primary full" type="button">送出評價</button>
    <p id="placeReviewMsg" class="status-text"></p>
  `);
  $("#submitPlaceReviewBtn").onclick = async ()=>{
    const rating = Number($("#placeRating").value||5);
    const text = ($("#placeReviewText").value||"").trim();
    const msg=$("#placeReviewMsg");
    if(text.length < 2){ msg.className="status-text error"; msg.textContent="請輸入至少 2 個字的評語。"; return; }
    msg.className="status-text"; msg.textContent="送出中...";
    try{ await api("reviewPlace",{placeId,rating,text}); closeModal(); setNotice("評價已送出。"); await sync(); }
    catch(err){ msg.className="status-text error"; msg.textContent=err.message; }
  };
}

function openAddPlace(){
  if(!requireAuth()) return;
  let placeCoverData = "";
  showModal("新增景點","送出後需經管理員審核才會公開。",`
    <label class="field"><span>景點名稱</span><input id="placeName" maxlength="40" placeholder="例如：星光橋"></label>
    <label class="field"><span>介紹</span><textarea id="placeDesc" maxlength="500" placeholder="特色、交通方式、適合什麼時候去？"></textarea></label>
    <label class="field"><span>Google 地圖連結（可選）</span><input id="placeMap" placeholder="https://maps.google.com/..."></label>
    <label class="field"><span>封面圖片（可選）</span>
      <div class="upload-tile" id="placeUploadTile" role="button" tabindex="0">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.2"/><path d="m21 15-4.5-4.5L6 21"/></svg>
        <span>點擊上傳封面圖片</span><small>可四角裁切，大小限制 3MB</small>
      </div>
      <input id="placeCoverFile" type="file" accept="image/*" class="hidden-file-input">
      <div id="placeCoverPreview" class="upload-preview-list"></div>
    </label>
    <button id="submitPlaceBtn" class="action-primary full" type="button">送出審核</button>
    <p id="placeMsg" class="status-text"></p>
  `);
  const tile=document.getElementById('placeUploadTile');
  const inp=document.getElementById('placeCoverFile');
  const prev=document.getElementById('placeCoverPreview');
  const renderPrev=()=>{ prev.innerHTML = placeCoverData ? `<div class="upload-preview-item"><img src="${placeCoverData}" alt="封面預覽"><button type="button" class="upload-remove" id="placeRemoveCover">移除</button></div>` : ""; const rm=document.getElementById('placeRemoveCover'); if(rm) rm.onclick=()=>{ placeCoverData=""; if(inp) inp.value=""; renderPrev(); }; };
  if(tile&&inp){ tile.onclick=()=>inp.click(); tile.onkeydown=(e)=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); inp.click(); } }; }
  if(inp) inp.onchange = async ()=>{
    const f = inp.files && inp.files[0]; if(!f) return;
    if(!(f.type||"").startsWith('image/')){ setNotice('請選擇圖片檔。'); inp.value=''; return; }
    if(f.size > 3*1024*1024){ setNotice('封面圖片需小於 3MB。'); inp.value=''; return; }
    try{ const r = await openCropper(f,{aspect:16/9,title:'裁切景點封面',outW:1200,outH:675}); if(r&&r.dataUrl){ placeCoverData=r.dataUrl; renderPrev(); } }
    catch(e){ if(!/取消/.test(e.message||'')) setNotice(e.message||'圖片處理失敗'); }
  };
  $("#submitPlaceBtn").onclick = async ()=>{
    const name=($("#placeName").value||"").trim(), desc=($("#placeDesc").value||"").trim(), mapUrl=($("#placeMap").value||"").trim();
    const msg=$("#placeMsg");
    const fail=(t)=>{ msg.className="status-text error"; msg.textContent=t; };
    if(!name) return fail("請輸入景點名稱。");
    if(!desc) return fail("請輸入景點介紹。");
    if(mapUrl && !/^https?:\/\//i.test(mapUrl)) return fail("地圖連結需以 https:// 開頭。");
    msg.className="status-text"; msg.textContent="送出中...";
    try{
      await api("createPlace",{name,desc,mapUrl,cover:placeCoverData});
      closeModal(); setNotice("景點已送出審核。"); await sync();
    }catch(err){
      fail(err.message || "送出失敗，請稍後再試。");
    }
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
  let reason = "";
  if (!approve) {
    const input = prompt("未通過原因（可留空，會顯示給投稿者）：", "");
    if (input === null) return;
    reason = String(input).trim();
  }
  try{ await api("adminReview",{kind,id,approve,reason}); await sync(); setNotice(approve ? "已通過審核。" : "已標記為不通過。"); }catch(e){ setNotice(e.message); }
}
function adminStatusLabel(status){
  return ({pending:"待審核", approved:"已通過", rejected:"未通過", resolved:"已處理", open:"待回覆", replied:"已回覆"})[status] || status || "—";
}
function adminTargetLabel(t){
  return ({post:"貼文", place:"景點", user:"成員", chat:"聊天室", chat_message:"訊息", comment:"留言"})[t] || t || "項目";
}
async function adminSetRole(userId, role){
  try{ await api("adminSetRole",{userId,role}); setNotice("身分組已更新。"); await sync(); }catch(e){ setNotice(e.message); await sync(); }
}

function reportTarget(targetType, targetId){
  if(!requireAuth()) return;
  showModal("檢舉","請說明檢舉原因。",`
    <label class="field"><span>原因（至少 2 個字）</span><textarea id="reportReason" maxlength="200" placeholder="請描述問題"></textarea></label>
    <button id="submitReportBtn" class="action-primary full" type="button">送出檢舉</button>
    <p id="reportMsg" class="status-text"></p>
  `);
  $("#submitReportBtn").onclick = async ()=>{
    const reason = $("#reportReason").value.trim();
    const msg = $("#reportMsg");
    if(reason.length < 2){ msg.className="status-text error"; msg.textContent="請輸入至少 2 個字的檢舉原因。"; return; }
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
function helpSvg(path){
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>';
}
function buildHelpHtml(){
  const ic = {
    home: helpSvg('<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V21h13V9.5"/>'),
    weather: helpSvg('<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M3 12h2M19 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    board: helpSvg('<path d="M4 4h10v10H4z"/><path d="M14 7h6v13H8v-6"/>'),
    users: helpSvg('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>'),
    chat: helpSvg('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"/>'),
    pin: helpSvg('<path d="M12 22s7-5.4 7-11.2A7 7 0 1 0 5 10.8C5 16.6 12 22 12 22Z"/><circle cx="12" cy="10" r="2.6"/>'),
    game: helpSvg('<rect x="3" y="7" width="18" height="10" rx="5"/><path d="M8 10v4M6 12h4M15.5 11h.01M17.5 13h.01"/>'),
    user: helpSvg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
    shield: helpSvg('<path d="M12 2 3 7v5c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V7Z"/><path d="m9 12 2 2 4-5"/>'),
    alert: helpSvg('<path d="M12 3 2 20h20L12 3Z"/><path d="M12 9v4M12 16h.01"/>'),
    download: helpSvg('<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>')
  };
  const sections = [
    ["快速開始", ic.home, [
      "首頁可以看汐止天氣、最新公告與活動倒數；下方「熱門功能」可快速前往匿名版、聊天、景點與遊戲。",
      "未登入也能瀏覽公開內容（首頁、公告、已通過的匿名版貼文、成員、景點、遊戲排行榜）。發文、聊天、加好友、玩遊戲與個人設定需要先登入。",
      "登入／註冊：點右上角頭像或首頁「登入 / 註冊」，可用 Google、Discord 或 Email。用 Email 註冊後，請到信箱（含垃圾郵件匣）點擊驗證連結，再回來登入；忘記密碼可按登入畫面的「忘記密碼？」。",
      "手機安裝：Android 可從安裝頁下載 APK；iPhone、iPad 與電腦可直接用瀏覽器使用網頁版，或把網頁加入主畫面。"
    ]],
    ["首頁：天氣、空氣與倒數", ic.weather, [
      "天氣區塊顯示汐止目前氣溫、體感溫度、降雨機率、風速、空氣品質（AQI 與 PM2.5），以及未來 4 天（今天、明天、後天、第 4 天）的最高／最低溫與降雨機率。",
      "天氣每 15 分鐘自動更新；沒網路或天氣服務暫時無回應時會顯示「天氣暫時無法載入」，不影響其他功能。",
      "活動倒數只會在管理員啟用後出現在首頁，顯示天／時／分／秒；未啟用時不顯示。",
      "最新公告：首頁只列出最新 3 則，點「查看全部」可看完整公告列表。"
    ]],
    ["匿名版", ic.board, [
      "發文：登入後點右上「發文」→ 閱讀發文規則並勾選「我已了解」→ 填標題、內容，可加標籤（用空白分隔）與照片／影片（最多 4 個，每個 3MB 以內；大圖會自動壓縮）。",
      "送出後狀態是「審核中」，管理員通過後才會公開；未通過時可在「個人檔案 → 貼文/審核」查看原因。",
      "互動：按讚、收藏、留言（點「留言」展開，輸入後按 Enter 或「送出」）。自己的貼文與留言可以刪除；別人的貼文或留言可以檢舉。",
      "匿名方式：貼文與留言對外只顯示「匿名用戶」，不顯示作者；管理員依站規可查看發文帳號。請勿在內容中自行揭露他人個資或違反站規。"
    ]],
    ["成員與好友", ic.users, [
      "成員頁以卡片顯示所有成員（頭像、暱稱、UID、大約位置、身分）。上方搜尋可輸入暱稱或 UID。",
      "加好友：點人物＋按鈕加入；按鈕變成打勾後再點一次即可移除好友。",
      "私訊：點對話圖示會開啟與對方的私訊；檢舉：點旗幟圖示並填寫原因。",
      "「位置」是依網路來源推估的縣市／國家，不是 GPS 定位。可在「設定 → 隱私設定」關閉公開位置或簡介。"
    ]],
    ["聊天室", ic.chat, [
      "聊天列表包含官方群組、群組與私訊，每列顯示最後一則訊息；已關閉通知的聊天室會標示「靜音」。",
      "建立群組：點右上「建立群組」→ 填群組名稱、簡介，並勾選要加入的成員（也可以只建立自己的群組）。",
      "傳訊息：輸入文字後按送出；點迴紋針可傳照片或影片（每個 3MB 以內）。回覆某則訊息時，輸入框上方會出現回覆列，可按 × 取消。",
      "訊息操作：點一下或長按訊息 →「回覆」「複製」；自己的訊息可「收回」（收回後所有人會看到「（已收回訊息）」）；別人的訊息可「檢舉」。",
      "聊天室右上「⋯」選單：關閉／開啟此聊天室通知、搜尋訊息（可清除搜尋結果）、檢舉聊天室；私訊可隱藏（之後到成員頁再按私訊即可重新開啟）。",
      "靜音的聊天室不會跳出新訊息通知，也不會觸發提示。"
    ]],
    ["景點", ic.pin, [
      "景點列表顯示已通過審核的景點：封面、名稱、平均分、介紹與最新 3 則評價。",
      "新增景點：點右上「新增景點」→ 填名稱、介紹，可選填 Google 地圖連結（https:// 開頭）與封面圖（選圖後可裁切 16:9）；送出後需等管理員審核。",
      "評價：點「評價」選 1–5 分並寫下至少 2 個字的評語，送出後立即更新評分；「Google 地圖」可外開連結；「檢舉」可回報不當內容。"
    ]],
    ["遊戲與測試員", ic.game, [
      "遊戲區目前為測試中，僅「測試員」以上身分可使用。未通過的人會看到申請卡片：按「申請測試員」填寫至少 5 字的原因，等待管理員審核；通過後即可使用遊戲區。",
      "四款遊戲都是簡化測試版：西洋棋（回合制簡化對戰，按「下一步」推進，最慢 6 回合定勝負）、五子棋（9×9，先連成 5 子獲勝）、猜詞遊戲（依提示輸入答案）、10x10 圈圈叉叉（先連成 6 子獲勝）。",
      "配對：按遊戲卡後約 2 秒會由 AI 對手接手。贏得對戰可獲得排行榜分數（西洋棋、五子棋、圈圈叉叉 +20 分；猜詞遊戲 +10 分），排行榜顯示各遊戲前 10 名。",
      "遊戲中可按右上「離開」結束；離開不扣分。"
    ]],
    ["個人檔案與設定", ic.user, [
      "個人檔案顯示頭像、橫幅、暱稱、UID、位置、簡介與身分徽章；下方分頁有「貼文/審核」「按讚」「收藏」「歷史」。按讚與收藏只會列出目前仍公開可見的貼文。",
      "未登入也能開啟「設定」使用「使用說明」「系統設定」「無障礙設定」；其他設定會先請你登入。",
      "個人檔案設定：修改暱稱、簡介，上傳頭像（裁切 1:1 圓形）與橫幅（裁切 16:9）；不選檔案就沿用原本圖片。",
      "系統設定：外觀（跟隨系統／淺色／深色）、字體大小（小／標準／大）、動畫效果開關。無障礙設定可調整字體大小與關閉動畫，減少動態干擾。",
      "隱私設定：控制是否公開位置與簡介。下載資料：匯出目前可見的帳戶資料 JSON。",
      "帳戶狀態：查看登入資訊、登出、綁定 Google／Discord、啟用 2FA（驗證器 App）與建立／使用密碼金鑰（Passkey）。綁定、2FA 與 Passkey 需要 Supabase 專案開啟對應功能；未啟用時會顯示提示訊息。"
    ]],
    ["管理面板", ic.shield, [
      "僅擁有者、開發者、首席管理員、管理員可見（開啟左側選單 → 管理面板）。",
      "成員列表：調整成員身分；不能變更自己的身分，也不能設定高於自己的權限。",
      "分析：成員數、貼文數、待審核數、訊息數、景點數等統計。",
      "全站設定：網站開關、關站原因、首頁倒數（標題與目標時間）。",
      "公告：發布站務公告。審核：測試員申請、待審核貼文（可填不通過原因）、待審核景點。",
      "檢舉審批：把檢舉標記為已處理或駁回。客服：查看使用者訊息並回覆。"
    ]],
    ["客服、通知、更新與離線", ic.alert, [
      "客服：在個人檔案右上點耳機圖示，登入後可留言給客服；管理員的回覆會保存在同一對話中。",
      "通知：第一次使用時會詢問是否開啟聊天室通知（需瀏覽器或系統允許）。開啟後，當你不在該聊天室或分頁時，新訊息會顯示系統通知；靜音聊天室不通知。若未看到通知，可重新允許權限或到瀏覽器／系統設定開啟。",
      "更新：App 每 30 秒自動檢查新版本，也可到「設定」最下方按「檢查更新」。網頁版更新會清除舊快取並重新載入；APK 會開啟瀏覽器下載新安裝檔，下載後點開覆蓋安裝即可，資料不會被清除。",
      "離線：沒有網路時會顯示離線畫面，恢復網路後會自動重新同步；也可按「重新嘗試」。",
      "媒體上傳：圖片與影片都直接上傳到站方空間，不支援貼外部網址。單檔上限 3MB。裁切工具可用滑桿縮放、拖曳移動圖片，或按「不裁切，使用原圖」。"
    ]],
    ["網頁版、APK 與資料", ic.download, [
      "網頁版與 Android APK 共用同一組帳號與資料（Supabase），用同一個帳號登入就看得到相同內容。",
      "APK 多了桌面圖示與 Android 系統通知；iOS 尚未推出 APK，可用 Safari 開啟網頁版，再按「分享 → 加入主畫面」像 App 一樣使用。",
      "資料儲存：帳號與站內資料存放於 Supabase（app_store），媒體存放於 Supabase Storage 公開空間；詳細說明請看「隱私權政策與免責條款」。",
      "常見問題：無法登入 → 確認 Email 已驗證，或按「忘記密碼？」重設；上傳失敗 → 確認檔案小於 3MB 且網路正常；沒看到新貼文 → 可能還在審核中。"
    ]]
  ];
  const toc = sections.map((s, i) => '<button type="button" class="help-chip" data-help-jump="help-' + i + '">' + esc(s[0]) + '</button>').join("");
  const body = sections.map((s, i) =>
    '<section class="card help-section" id="help-' + i + '"><div class="help-head"><span class="help-ico" aria-hidden="true">' + s[1] + '</span><h3>' + esc(s[0]) + '</h3></div><ul class="help-list">' +
    s[2].map(line => '<li>' + line + '</li>').join("") + '</ul></section>').join("");
  return '<div class="help-intro card"><p class="card-title">汐止匿名版使用說明</p><p class="card-meta">整理了每一項功能的用途與操作方式；點下方標籤可跳到對應段落。</p><div class="help-toc">' + toc + '</div></div>' + body;
}
function bindHelpJumps(root){
  $$("[data-help-jump]", root).forEach(btn => btn.onclick = () => {
    const el = document.getElementById(btn.dataset.helpJump);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}
function openSettings(){
  showView("settingsView");
}
const SETTINGS_GUEST_OK = ["settingsHelp", "settingsSystem", "settingsAccessibility"];
function openSettingsDetail(key){
  if (!SETTINGS_GUEST_OK.includes(key) && !requireAuth()) return;
  const map = {
    settingsProfile:["個人檔案設定","暱稱、簡介、頭像與橫幅"],
    settingsSystem:["系統設定","主題、字體與動畫"],
    settingsPrivacy:["隱私設定","公開資訊控制"],
    settingsData:["下載資料","匯出你的資料"],
    settingsAccessibility:["無障礙設定","可讀性與動效"],
    settingsHelp:["使用說明","各項功能與操作步驟"],
    settingsAccount:["帳戶狀態","登入與帳戶資訊"]
  };
  const t = map[key] || ["設定",""];
  $("#settingsDetailTitle").textContent = t[0];
  $("#settingsDetailSub").textContent = t[1];
  const body = $("#settingsDetailBody");
  const me = state.me;
  if (key==="settingsProfile") {
    const owned = new Set((me?.inventory)||[]);
    const catalog = state.shopCatalog||[];
    const frames = catalog.filter(x=>x.type==='frame' && owned.has(x.id));
    const effects = catalog.filter(x=>x.type==='bio_effect' && owned.has(x.id));
    body.innerHTML = `
      <div class="card">
        <label class="field"><span>暱稱</span><input id="setName" value="${esc(me?.name||"")}" maxlength="20"></label>
        <label class="field"><span>簡介</span><textarea id="setBio" maxlength="160">${esc(me?.bio||"")}</textarea></label>

        <label class="field"><span>頭像（上傳圖片）</span>
          <div class="upload-tile" id="avatarUploadTile" role="button" tabindex="0">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.2"/><path d="m21 15-4.5-4.5L6 21"/></svg>
            <span>點擊上傳頭像</span><small>1:1 裁切，大小限制 2MB</small>
          </div>
          <input id="setAvatarFile" type="file" accept="image/*" class="hidden-file-input">
          <input id="setAvatar" type="hidden" value="${esc(me?.avatar||"")}">
          <div id="avatarPreview" class="upload-preview-list"></div>
        </label>

        <label class="field"><span>橫幅（上傳圖片）</span>
          <div class="upload-tile" id="bannerUploadTile" role="button" tabindex="0">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.2"/><path d="m21 15-4.5-4.5L6 21"/></svg>
            <span>點擊上傳橫幅</span><small>16:9 裁切，大小限制 3MB</small>
          </div>
          <input id="setBannerFile" type="file" accept="image/*" class="hidden-file-input">
          <input id="setBanner" type="hidden" value="${esc(me?.banner||"")}">
          <div id="bannerPreview" class="upload-preview-list"></div>
        </label>

        <p class="field-hint">不選檔案則保留原本圖片。</p>
        <button id="saveProfileBtn" class="action-primary" type="button">儲存個人檔案</button>
        <p id="setProfileMsg" class="status-text"></p>
      </div>

      <div class="card" style="margin-top:12px">
        <p class="card-title">頭像框 / 簡介特效</p>
        <label class="field"><span>頭像框（已擁有）</span>
          <select id="equipFrame"><option value="">不使用</option>${frames.map(it=>'<option value="'+esc(it.id)+'" '+((me?.equipped?.frame===it.id)?'selected':'')+'>'+esc(it.name)+'</option>').join('')}</select>
        </label>
        <label class="field"><span>簡介特效（已擁有）</span>
          <select id="equipBioEffect"><option value="">不使用</option>${effects.map(it=>'<option value="'+esc(it.id)+'" '+((me?.equipped?.bio_effect===it.id)?'selected':'')+'>'+esc(it.name)+'</option>').join('')}</select>
        </label>
        <p class="field-hint">可到商店限時免費領取（至 2027/1/20）。</p>
      </div>`;
    const bindImg = (tileId, inputId, hiddenId, prevId, aspect, outW, outH, maxBytes, label) => {
      const tile=document.getElementById(tileId), inp=document.getElementById(inputId), hid=document.getElementById(hiddenId), prev=document.getElementById(prevId);
      const render = ()=>{ const url=(hid?.value||"").trim(); prev.innerHTML = url ? `<div class="upload-preview-item"><img src="${esc(url)}" alt="${label}預覽"><button type="button" class="upload-remove" data-remove-preview="${prevId}">移除</button></div>` : ""; prev.querySelectorAll('[data-remove-preview]').forEach(b=>b.onclick=()=>{ if(hid) hid.value=''; if(inp) inp.value=''; render(); }); };
      render();
      if(tile&&inp){ tile.onclick=()=>inp.click(); tile.onkeydown=(e)=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); inp.click(); } }; }
      if(inp) inp.onchange = async ()=>{
        const f = inp.files && inp.files[0]; if(!f) return;
        if(!(f.type||"").startsWith('image/')){ setNotice('請選擇圖片檔。'); inp.value=''; return; }
        if(f.size > maxBytes){ setNotice(label+'圖片需小於 '+Math.round(maxBytes/1024/1024)+'MB。'); inp.value=''; return; }
        try{ const r = await openCropper(f,{aspect, title:'裁切'+label, outW, outH}); if(r&&r.dataUrl){ hid.value=r.dataUrl; render(); } }
        catch(e){ if(!/取消/.test(e.message||'')) setNotice(e.message||'圖片處理失敗'); }
      };
    };
    bindImg('avatarUploadTile','setAvatarFile','setAvatar','avatarPreview',1,512,512,2*1024*1024,'頭像');
    bindImg('bannerUploadTile','setBannerFile','setBanner','bannerPreview',16/9,1200,675,3*1024*1024,'橫幅');
    $("#saveProfileBtn").onclick = saveProfile;
    // auto-save name/bio on blur (immediate sync feel)
    const autoSaveProfile = async ()=>{ try{ const name=($("#setName").value||"").trim(); const bio=($("#setBio").value||"").trim(); if(!name) return; await api("updateProfile",{name,bio,avatar:($("#setAvatar")?.value||"").trim(),banner:($("#setBanner")?.value||"").trim()}); showToast("已儲存"); await sync(); }catch(e){} };
    $("#setName").onblur = autoSaveProfile;
    $("#setBio").onblur = autoSaveProfile;
    const ef=document.getElementById('equipFrame');
    if(ef) ef.onchange = async ()=>{ try{ await api('equipItem',{type:'frame', itemId:ef.value}); showToast('已更新頭像框'); await sync(); }catch(e){ setNotice(e.message||'更新失敗'); } };
    const eb=document.getElementById('equipBioEffect');
    if(eb) eb.onchange = async ()=>{ try{ await api('equipItem',{type:'bio_effect', itemId:eb.value}); showToast('已更新簡介特效'); await sync(); }catch(e){ setNotice(e.message||'更新失敗'); } };
  } else if (key==="settingsSystem") {
    body.innerHTML = `
      <div class="card">
        <label class="field"><span>外觀模式</span>
          <select id="setTheme"><option value="system">跟隨系統</option><option value="light">淺色</option><option value="dark">深色</option></select>
        </label>
        <label class="field"><span>字體大小</span>
          <select id="setFont"><option value="small">小</option><option value="standard">標準</option><option value="large">大</option></select>
        </label>
        <label class="check-line"><input id="setAnim" type="checkbox"><span>啟用動畫效果</span></label>
        <p class="field-hint">設定會在你更改後立即儲存並同步。</p>
      </div>`;
    $("#setTheme").value = settings.theme;
    $("#setFont").value = settings.fontSize;
    $("#setAnim").checked = settings.animations !== false;
    const autoSaveSystem = ()=>{ settings.theme=$("#setTheme").value; settings.fontSize=$("#setFont").value; settings.animations=$("#setAnim").checked; saveSettings(); applySettings(); syncSettingsToServer(); showToast("已儲存設定"); };
    $("#setTheme").onchange = autoSaveSystem; $("#setFont").onchange = autoSaveSystem; $("#setAnim").onchange = autoSaveSystem;
  } else if (key==="settingsAccessibility") {
    body.innerHTML = `
      <div class="card">
        <label class="field"><span>色盲模式</span>
          <select id="setColorblind">
            <option value="none">關閉</option>
            <option value="protanopia">紅色盲（Protanopia）</option>
            <option value="deuteranopia">綠色盲（Deuteranopia）</option>
            <option value="tritanopia">藍色盲（Tritanopia）</option>
            <option value="achromatopsia">全色盲（高對比灰階）</option>
          </select>
        </label>
        <p class="field-hint">色盲模式會立即套用並同步到帳號設定。</p>
      </div>`;
    $("#setColorblind").value = settings.colorblind || "none";
    $("#setColorblind").onchange = ()=>{ settings.colorblind=$("#setColorblind").value; saveSettings(); applySettings(); syncSettingsToServer(); showToast("已儲存無障礙設定"); };
  } else if (key==="settingsPrivacy") {
    const p = me?.privacy || {showLocation:true, showBio:true, dmFrom:"everyone"};
    const blocked = (me?.blockedUsers||[]);
    body.innerHTML = `
      <div class="card">
        <label class="check-line"><input id="privLocation" type="checkbox" ${p.showLocation!==false?"checked":""}><span>公開顯示我的位置（縣市/國家）</span></label>
        <label class="check-line"><input id="privBio" type="checkbox" ${p.showBio!==false?"checked":""}><span>公開顯示我的簡介</span></label>
        <label class="field" style="margin-top:10px"><span>誰可以傳陌生訊息給我</span>
          <select id="privDmFrom"><option value="everyone">所有人</option><option value="friends">僅好友</option><option value="nobody">不允許</option></select>
        </label>
        <p class="field-hint">設定變更會立即儲存。</p>
        <p class="card-meta" style="margin-top:10px">聊天版發文若選匿名，公開仍不會顯示你的身份；管理員在管理面板可查看必要資訊。</p>
      </div>
      <div class="card" style="margin-top:12px">
        <p class="card-title">已封鎖的人</p>
        <div id="blockedUsersList" class="list-stack">${blocked.length?blocked.map(id=>'<div class="row-item"><div class="left"><p class="title">'+esc(id)+'</p></div><button class="mini-btn" data-unblock="'+esc(id)+'">解除封鎖</button></div>').join(''):'<p class="muted">目前沒有封鎖的人。</p>'}</div>
      </div>`;
    $("#privDmFrom").value = p.dmFrom || "everyone";
    const autoSavePrivacy = async ()=>{
      try{ await api("updatePrivacy",{showLocation:$("#privLocation").checked, showBio:$("#privBio").checked, dmFrom:$("#privDmFrom").value}); showToast("已儲存隱私設定"); await sync(); }
      catch(e){ setNotice(e.message||"儲存失敗"); }
    };
    $("#privLocation").onchange = autoSavePrivacy; $("#privBio").onchange = autoSavePrivacy; $("#privDmFrom").onchange = autoSavePrivacy;
    body.querySelectorAll('[data-unblock]').forEach(btn=>btn.onclick=async()=>{ try{ await api('unblockUser',{userId:btn.dataset.unblock}); await sync(); openSettingsDetail('settingsPrivacy'); }catch(e){ setNotice(e.message); } });
  } else if (key==="settingsData") {
    body.innerHTML = `<div class="card"><p class="card-title">下載資料</p><p class="card-body">可匯出你目前在本機可見的帳戶資料 JSON。</p><button id="downloadDataBtn" class="action-primary" type="button">下載我的資料</button></div>`;
    $("#downloadDataBtn").onclick = downloadMyData;
  } else if (key==="settingsHelp") {
    body.innerHTML = buildHelpHtml();
    bindHelpJumps(body);
  } else if (key==="settingsAccount") {
    body.innerHTML = `<div class="card">
      <p class="card-title">帳戶狀態</p>
      <p class="card-body">${me?`已登入：${esc(me.name)}\nEmail：${esc(me.email||"")}\nUID：${esc(me.uid||"")}\n身分：${esc(roleLabel(me.role))}`:"尚未登入"}</p>
      ${me?`<button id="logoutBtn" class="action-plain" type="button" style="margin-top:10px">登出</button>`:`<button id="openAuthFromAccount" class="action-primary" type="button" style="margin-top:10px">登入 / 註冊</button>`}
    </div>
    ${me?`
    <div class="card">
      <p class="card-title">帳號綁定</p>
      <p class="card-meta">可將 Google / Discord 綁定到同一個帳號。已綁定會顯示狀態。</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
        <button class="action-plain small" id="linkGoogleBtn" type="button">綁定 Google</button>
        <button class="action-plain small" id="linkDiscordBtn" type="button">綁定 Discord</button>
      </div>
      <p id="linkMsg" class="status-text">正在確認綁定狀態...</p>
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
    if (me) {
      $("#logoutBtn").onclick = doLogout;
    const delBtn = document.getElementById("deleteAccountBtn");
    if(delBtn) delBtn.onclick = async ()=>{ if(!confirm("確定要申請刪除帳號嗎？")) return; if(!confirm("第二次確認：刪除後將進入 30 天反悔期，逾期才正式刪除。")) return; const typed = prompt("第三次確認：請輸入「刪除我的帳號」"); if(typed !== "刪除我的帳號"){ setNotice("確認文字不正確，已取消。"); return; } try{ await api("requestDeleteAccount",{confirm:true}); setNotice("已申請刪除帳號（30 天反悔期）。"); await sync(); openSettingsDetail("settingsAccount"); }catch(e){ setNotice(e.message||"申請失敗"); } };
    const cancelDelBtn = document.getElementById("cancelDeleteAccountBtn");
    if(cancelDelBtn) cancelDelBtn.onclick = async ()=>{ try{ await api("cancelAccountDeletion",{}); setNotice("已取消刪除申請。"); await sync(); openSettingsDetail("settingsAccount"); }catch(e){ setNotice(e.message||"取消失敗"); } };
    (async ()=>{ const msg=document.getElementById("linkMsg"); if(!msg||!sb) return; try{ const {data}=await sb.auth.getUser(); const user=data&&data.user; const providers=(user&&(user.app_metadata?.providers||(user.identities||[]).map(i=>i.provider)))||[]; const hasGoogle=providers.includes('google'); const hasDiscord=providers.includes('discord'); const g=document.getElementById('linkGoogleBtn'); const d=document.getElementById('linkDiscordBtn'); if(g){g.textContent=hasGoogle?"Google 已綁定":"綁定 Google"; g.disabled=hasGoogle;} if(d){d.textContent=hasDiscord?"Discord 已綁定":"綁定 Discord"; d.disabled=hasDiscord;} msg.textContent=(hasGoogle||hasDiscord)?"已顯示目前綁定狀態。":"尚未綁定 Google / Discord。"; }catch(e){ msg.textContent="無法確認綁定狀態。"; } })();
    } else {
      $("#openAuthFromAccount").onclick = openAuth;
    }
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
  const name = ($("#setName").value||"").trim();
  const bio = ($("#setBio").value||"").trim();
  if (!name) { msg.className="status-text error"; msg.textContent="請輸入暱稱。"; return; }
  if (name.length > 20) { msg.className="status-text error"; msg.textContent="暱稱最多 20 個字。"; return; }
  if (bio.length > 160) { msg.className="status-text error"; msg.textContent="簡介最多 160 個字。"; return; }
  try{
    let avatar = ($("#setAvatar")?.value||"").trim();
    let banner = ($("#setBanner")?.value||"").trim();
    const avatarFile = $("#setAvatarFile")?.files?.[0];
    const bannerFile = $("#setBannerFile")?.files?.[0];
    if (avatarFile && !avatar) { msg.textContent="上傳頭像中..."; avatar = await uploadFile(avatarFile, {crop:true, aspect:1, round:true}); }
    if (bannerFile && !banner) { msg.textContent="上傳橫幅中..."; banner = await uploadFile(bannerFile, {crop:true, aspect:16/9, round:false}); }
    const payload = { name, bio, avatar, banner };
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
    msg.className="status-text";
    msg.textContent="已儲存。";
    await sync();
  }catch(e){
    if (e && /已取消/.test(e.message || "")) { msg.className="status-text"; msg.textContent="已取消上傳，未儲存變更。"; return; }
    msg.className="status-text error"; msg.textContent=e.message || "儲存失敗，請稍後再試。";
  }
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
  setTimeout(()=>URL.revokeObjectURL(a.href), 1500);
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
  if(!canUseGames()){
    setNotice("遊戲區目前僅限測試員使用，請在上方按「申請測試員」。");
    const gate = $("#gamesGate"); if (gate && gate.scrollIntoView) gate.scrollIntoView({behavior:"smooth", block:"center"});
    return;
  }
  if (state.game && !state.game.winner) { setNotice("請先按右上「離開」結束目前的遊戲。"); return; }
  const g = { type: game, status:"matching", startedAt:Date.now(), board:null, turn:"player", winner:null };
  state.game = g;
  $("#gameStage").classList.remove("hidden");
  $("#gameStageTitle").textContent = ({chess:"西洋棋（簡化）",go:"五子棋",draw:"猜詞遊戲",connect6:"10x10 圈圈叉叉"})[game] || "遊戲";
  $("#gameStageStatus").textContent = "正在準備棋局...";
  renderGame();
  setTimeout(()=>{
    if(state.game === g && g.status==="matching"){
      g.status="playing";
      g.vs="AI";
      setupGameBoard();
      if (state.game === g) {
        $("#gameStageStatus").textContent = "已配對到 AI 對手，開始對戰。";
        renderGame();
      }
    }
  }, 1500);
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
    g.board = "draw"; g.turn = "player";
    const pairs = [
      ["汐止火車站","搭火車通勤、轉乘公車的地方"],
      ["拱北殿","可以賞楓、爬山的百年古廟"],
      ["星光橋","跨越基隆河的自行車與行人橋"],
      ["汐止觀光夜市","晚上覓食、吃小吃的去處"],
      ["大尖山","汐止的後花園，山頂可看夜景"],
      ["姜子寮絕壁","有瀑布與步道的登山景點"]
    ];
    const pick = pairs[Math.floor(Math.random()*pairs.length)];
    g.answer = pick[0]; g.hint = pick[1]; g.tries = 0;
  }
}
function renderGame(){
  const g = state.game; if(!g) return;
  const wrap = $("#gameBoardWrap");
  if (g.status==="matching"){ wrap.innerHTML = `<div class="empty">正在準備棋局...</div>`; return; }
  if (g.type==="connect6" || g.type==="go") {
    const size=g.size;
    const need = g.type==="connect6" ? 6 : 5;
    wrap.innerHTML = `<p class="card-meta" style="margin:0 0 8px">${g.type==="connect6"?"10×10 棋盤，黑棋先手，先連成 6 子獲勝。":"9×9 棋盤，黑棋先手，先連成 5 子獲勝。"}</p>
      <div class="board-grid" style="grid-template-columns:repeat(${size},30px)">${g.board.flatMap((row,r)=>row.map((cell,c)=>`<button class="cell ${(r+c)%2?"dark":""}" type="button" aria-label="第${r+1}列第${c+1}行" data-cell="${r}-${c}">${cell==="B"?"●":cell==="W"?"○":""}</button>`)).join("")}</div>
      <p class="card-meta" style="margin-top:10px">${g.winner? (g.winner==="player"?"你贏了！已加 20 分。":g.winner==="ai"?"AI 對手獲勝，再挑戰一次吧。":"棋盤已滿，平手。") : (g.turn==="player"?"輪到你，點空格下棋。":"AI 思考中...")}</p>`;
    $$("#gameBoardWrap [data-cell]").forEach(btn=>btn.onclick=()=>playCell(btn.dataset.cell));
    if (g.winner || g.turn!=="player") $$("#gameBoardWrap [data-cell]").forEach(btn=>btn.disabled=true);
  } else if (g.type==="chess") {
    if (g.winner) {
      wrap.innerHTML = `<div class="card"><p class="card-title">西洋棋（簡化對戰）</p><p class="card-body">${g.winner==="player"?"你贏了！已加 20 分。":"AI 對手獲勝，再挑戰一次吧。"}</p><p class="card-meta">按右上「離開」可收起遊戲，或再選一款遊戲挑戰。</p></div>`;
      return;
    }
    wrap.innerHTML = `<div class="card"><p class="card-title">西洋棋（簡化測試版）</p><p class="card-body">這是簡化回合制對戰：每按一次「下一步」推進一回合，AI 也會回應；最多 6 回合內會分出勝負。</p><div class="place-actions"><button class="action-primary small" id="chessMoveBtn" type="button">下一步</button></div><p class="card-meta" id="chessStatus">目前回合：${g.moves||0}</p></div>`;
    $("#chessMoveBtn").onclick = ()=>{
      if(g.winner) return;
      g.moves=(g.moves||0)+1;
      if (g.moves>=6 || Math.random()>0.6){ endGame(Math.random()>0.5?"player":"ai"); return; }
      const st = $("#chessStatus"); if (st) st.textContent = `目前回合：${g.moves}（AI 已回應）`;
    };
  } else if (g.type==="draw") {
    if (g.winner) {
      const ok = g.winner==="player";
      wrap.innerHTML = `<div class="card"><p class="card-title">猜詞遊戲（測試版）</p><p class="card-body">${ok?"答對了！答案就是「"+esc(g.answer)+"」，已加 10 分。":"三次機會用完，答案是「"+esc(g.answer)+"」。"}</p><p class="card-meta">按右上「離開」可收起遊戲，或再選一款遊戲挑戰。</p></div>`;
      return;
    }
    wrap.innerHTML = `<div class="card"><p class="card-title">猜詞遊戲（測試版）</p><p class="card-body">提示：${esc(g.hint||"")}</p><label class="field"><span>輸入你猜的答案（至少 2 個字，共 3 次機會）</span><input id="drawGuess" maxlength="20" placeholder="例如：景點或地名" autocomplete="off"></label><button id="drawGuessBtn" class="action-primary small" type="button">送出答案</button><p id="drawMsg" class="card-meta"></p></div>`;
    const submit = ()=>{
      const inp = $("#drawGuess"); const v = ($("#drawGuess")?.value||"").trim();
      const m = $("#drawMsg");
      if (v.length < 2) { if (m) m.textContent = "請輸入至少 2 個字的答案。"; return; }
      const ans = g.answer || "";
      g.tries = (g.tries||0)+1;
      if (v === ans || ans.includes(v) || (v.length >= 2 && ans.split(/(?=.)/).length >= 2 && ans.includes(v))) {
        if (m) m.textContent = "答對了！已加分。";
        endGame("player", 10);
        return;
      }
      if (g.tries >= 3) { if (m) m.textContent = "三次機會用完，答案是「" + ans + "」。"; endGame("ai"); return; }
      if (m) m.textContent = "不太對，再試試（答案共 " + ans.length + " 個字，還有 " + (3 - g.tries) + " 次機會）。";
      if (inp) inp.select();
    };
    $("#drawGuessBtn").onclick = submit;
    const gi = $("#drawGuess"); if (gi) gi.addEventListener("keydown", e=>{ if(e.key==="Enter" && !e.isComposing){ e.preventDefault(); submit(); } });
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
    if(state.game !== g || g.winner) return;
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
    $("#gameStageStatus").textContent = "你贏了！已加 " + points + " 分。";
    renderGame();
    try{ await api("gameScore",{game:g.type, delta:points}); await sync(); }catch{ setNotice("分數儲存失敗，請確認網路後再試。"); }
    return;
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
  const notifBtn = document.getElementById('notifBtn');
  if(notifBtn) notifBtn.onclick = ()=>{ if(!requireAuth()) return; showView('notificationsView'); renderNotifications(); };
  const moreBtn = document.getElementById('drawerMoreBtn');
  const morePanel = document.getElementById('drawerMorePanel');
  const moreClose = document.getElementById('drawerMoreClose');
  if(moreBtn) {
    moreBtn.onclick = ()=>{
      if($("#drawer").classList.contains("more-open")) {
        // Close: slide back
        $("#drawer").classList.remove("more-open");
        if(morePanel) morePanel.classList.add("hidden");
      } else {
        // Open: slide out
        $("#drawer").classList.add("more-open");
        if(morePanel) morePanel.classList.remove("hidden");
        // Position panel after drawer opens
        setTimeout(()=>{ if(morePanel) morePanel.style.right = "0"; }, 100);
      }
    };
  }
  if(moreClose) moreClose.onclick = ()=>{ $("#drawer").classList.remove("more-open"); if(morePanel) morePanel.classList.add("hidden"); };
  const mRetry = document.getElementById('maintenanceRetryBtn');
  if(mRetry) mRetry.onclick = ()=>{ sync().then(()=>{ if(state.site&&state.site.siteOpen!==false) showMaintenance(false); }); };
  const supportSendBtn = document.getElementById('supportSendBtn');
  if(supportSendBtn) supportSendBtn.onclick = async ()=>{
    const input=document.getElementById('supportInput'); const msg=(input?.value||'').trim();
    const hint=document.getElementById('supportHint');
    if(!msg){ if(hint) hint.textContent='請輸入訊息。'; return; }
    if(!requireAuth()) return;
    try{ supportSendBtn.disabled=true; await api('supportMessage',{text:msg}); if(input) input.value=''; if(hint) hint.textContent='已送出。'; await sync(); renderSupportView(); }catch(e){ if(hint) hint.textContent=e.message||'送出失敗'; } finally{ supportSendBtn.disabled=false; }
  };
  const suggestBtn = document.getElementById('sendSuggestBtn');
  if(suggestBtn) suggestBtn.onclick = async ()=>{
    const ta=document.getElementById('suggestText'); const msg=(ta?.value||'').trim(); const hint=document.getElementById('suggestMsg');
    if(msg.length<5){ if(hint) hint.textContent='請至少輸入 5 個字。'; return; }
    if(!requireAuth()) return;
    try{ suggestBtn.disabled=true; await api('supportMessage',{text:'[建議] '+msg}); if(ta) ta.value=''; if(hint) hint.textContent='已送出建議，謝謝你。'; }catch(e){ if(hint) hint.textContent=e.message||'送出失敗'; } finally{ suggestBtn.disabled=false; }
  };
  const applyFromApply = document.getElementById('applyTesterFromApply');
  if(applyFromApply) applyFromApply.onclick = ()=>{ if(!requireAuth()) return; openTesterApply(); };
  function closeDrawer(){ $("#drawer").classList.remove("open"); $("#drawerMask").classList.add("hidden"); }
  $$(".drawer-item").forEach(btn=>{
    if(btn.id==='drawerMoreBtn') return; // has its own handler
    btn.onclick=()=>{ const go=btn.dataset.go; if(!go) return; closeDrawer(); if(go==="adminView" && !isAdmin()) return; if(go==="profileView" && !state.me){ openAuth(); return; } if(go==="supportView" && !state.me){ openAuth(); return; } showView(go); };
  });
  $$(".tab").forEach(btn=>btn.onclick=()=>showView(btn.dataset.tab));
  $$("[data-go]").forEach(btn=>{ if(btn.classList.contains("drawer-item")) return; btn.addEventListener("click", ()=>showView(btn.dataset.go)); });

  $("#profileTopBtn").onclick = ()=>{ if(!state.me) openAuth(); else showView("profileView"); };
  const heroLogin = $("#heroLoginBtn"); if (heroLogin) heroLogin.onclick = openAuth;
  const heroProfile = $("#heroProfileBtn"); if (heroProfile) heroProfile.onclick = ()=>showView("profileView");
  const heroHelp = $("#heroHelpBtn"); if (heroHelp) heroHelp.onclick = ()=>openSettingsDetail("settingsHelp");
  const checkUpd = $("#checkUpdateBtn"); if (checkUpd) checkUpd.onclick = async ()=>{ setNotice("檢查更新中..."); await checkForUpdates(true); };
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
  const forgotBtn = $("#forgotPassBtn"); if (forgotBtn) forgotBtn.onclick = doForgotPassword;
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
  const authClose = $("#authCloseBtn"); if (authClose) authClose.onclick = closeAuth;
  $("#authModal").addEventListener("click",(e)=>{ if(e.target.id==="authModal") closeAuth(); });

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
    showModal("建立群組","建立後會產生邀請碼，請把邀請碼給想加入的人（不會自動拉人）。",`
      <label class="field"><span>群組名稱</span><input id="groupName" maxlength="30" placeholder="例如：汐止吃貨團"></label>
      <label class="field"><span>簡介（可選）</span><input id="groupDesc" maxlength="60" placeholder="群組主題"></label>
      <div class="divider"></div>
      <p class="field-group-title">或用邀請碼加入群組</p>
      <label class="field"><span>邀請碼</span><input id="joinGroupCodeInput" maxlength="20" placeholder="輸入邀請碼"></label>
      <button id="joinGroupCodeBtn" class="action-plain full" type="button">加入群組</button>
      <button id="createGroupBtn" class="action-primary full" type="button" style="margin-top:12px">建立群組</button>
      <p id="groupMsg" class="status-text"></p>
    `);
    $("#joinGroupCodeBtn").onclick = async ()=>{
      const code = ($("#joinGroupCodeInput").value||"").trim();
      const msg = $("#groupMsg");
      if(!code){ msg.className="status-text error"; msg.textContent="請輸入邀請碼。"; return; }
      msg.className="status-text"; msg.textContent="加入中...";
      try{ const res = await api('joinGroupCode',{code}); closeModal(); setNotice("已加入群組。"); await sync(); showView("chatView"); if(res && res.groupId) openChat("group", res.groupId); }
      catch(err){ msg.className="status-text error"; msg.textContent = err.message || "加入失敗。"; }
    };
    $("#createGroupBtn").onclick = async ()=>{
      const name = ($("#groupName").value||"").trim();
      const desc = ($("#groupDesc").value||"").trim();
      const msg = $("#groupMsg");
      if (!name) { msg.className="status-text error"; msg.textContent="請輸入群組名稱。"; return; }
      msg.className="status-text"; msg.textContent="建立中...";
      try{
        const res = await api("createGroup",{name, desc});
        closeModal(); setNotice("群組已建立。邀請碼：" + (res.joinCode||"")); await sync(); showView("chatView");
        if (res && res.groupId) openChat("group", res.groupId);
      }catch(err){ msg.className="status-text error"; msg.textContent = err.message || "建立失敗，請稍後再試。"; }
    };
  };
  $("#chatRoomMenuBtn").onclick = ()=>{
    const c = state.currentChat; if(!c) return;
    const room = currentRoom();
    showModal("聊天室選項", room?.name||"", `
      <div class="list-stack">
        <button class="settings-menu-item" id="muteChatBtn" type="button"><span class="sm-label">${room?.muted?"開啟此聊天室通知":"關閉此聊天室通知"}</span><span class="sm-state">${room?.muted?"目前靜音":"目前開啟"}</span></button>
        ${c.scope==="direct"?`<button class="settings-menu-item" id="hideChatBtn" type="button"><span class="sm-label">隱藏此私訊</span></button>`:``}
        ${(c.scope==="group" && room && room.joinCode)?`<button class="settings-menu-item" id="copyGroupCodeBtn" type="button"><span class="sm-label">複製邀請碼</span><span class="sm-state">${esc(room.joinCode)}</span></button>`:''}
        ${(c.scope==="group")?`<button class="settings-menu-item" id="leaveGroupBtn" type="button"><span class="sm-label">離開群組</span></button>`:''}
        ${("Notification" in window && Notification.permission !== "granted") ? `<button class="settings-menu-item" id="enableNotifBtn" type="button"><span class="sm-label">開啟新訊息通知</span><span class="sm-state">${Notification.permission === "denied" ? "瀏覽器已封鎖" : "尚未開啟"}</span></button>` : ""}
        <button class="settings-menu-item" id="searchChatBtn" type="button"><span class="sm-label">搜尋訊息</span></button>
        <button class="settings-menu-item" id="reportChatBtn" type="button"><span class="sm-label">檢舉聊天室</span></button>
      </div>
      ${c.scope==="direct"?`<p class="field-hint">隱藏後不會出現在聊天列表，之後可從「成員」頁再按私訊重新開啟。</p>`:``}`);
    $("#muteChatBtn").onclick = async ()=>{ try{ await api("toggleChatMute",{scope:c.scope, roomId:c.id}); closeModal(); await sync(); renderChatRoom(); }catch(e){ setNotice(e.message);} };
    const hb=$("#hideChatBtn"); if(hb) hb.onclick = async ()=>{ try{ await api("toggleChatHide",{scope:c.scope, roomId:c.id}); closeModal(); await sync(); showView("chatView"); }catch(e){ setNotice(e.message);} };
    const cg=$("#copyGroupCodeBtn"); if(cg) cg.onclick = async ()=>{ try{ await navigator.clipboard.writeText(room.joinCode||""); setNotice("已複製邀請碼。"); }catch{ prompt("邀請碼", room.joinCode||""); } };
    const lg=$("#leaveGroupBtn"); if(lg) lg.onclick = async ()=>{ if(!confirm("確定要離開此群組嗎？")) return; try{ await api('leaveGroup',{groupId:c.id}); closeModal(); await sync(); showView('chatView'); }catch(e){ setNotice(e.message);} };
    const enableNotif = $("#enableNotifBtn"); if (enableNotif) enableNotif.onclick = async ()=>{ closeModal(); await requestNotifyPermission(); };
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
    // tokens may be in hash (implicit flow) or query (PKCE)
    const hash = new URLSearchParams((u.hash || "").replace(/^#/, ""));
    const query = new URLSearchParams(u.search || "");
    const access_token = hash.get("access_token") || query.get("access_token");
    const refresh_token = hash.get("refresh_token") || query.get("refresh_token");
    const code = hash.get("code") || query.get("code");
    const type = hash.get("type") || query.get("type") || "";
    if (access_token && refresh_token) {
      const { data, error } = await sb.auth.setSession({ access_token, refresh_token });
      if (error) throw error;
      if (data && data.session) { await bridgeSupabaseSession(data.session); return { ok:true, recovery: type === "recovery" }; }
    } else if (code) {
      const { data, error } = await sb.auth.exchangeCodeForSession(code);
      if (error) throw error;
      if (data && data.session) { await bridgeSupabaseSession(data.session); return { ok:true, recovery: type === "recovery" }; }
    }
    return { ok:false, error:"回跳網址沒有登入資訊" };
  } catch (e) {
    console.warn("auth callback failed", e);
    return { ok:false, error: friendlyAuthMessage(e.message || "登入回跳處理失敗") };
  }
}

async function setupNativeAuthCallback(){
  if (!IS_NATIVE || !window.Capacitor) return;
  try {
    const App = window.Capacitor.Plugins && window.Capacitor.Plugins.App;
    if (!App) return;
    const handleUrl = async (url)=>{
      if (!url || !url.includes("auth-callback")) return;
      const result = await handleAuthCallbackUrl(url);
      await sync();
      if (state.me) {
        closeAuth();
        showView("homeView");
        setNotice("登入成功。");
      } else {
        showAuthError((result && result.error) ? result.error : "登入回跳處理失敗，請再試一次。");
      }
    };
    if (App.addListener) {
      App.addListener("appUrlOpen", ({ url }) => { handleUrl(url); });
    }
    if (App.getLaunchUrl) {
      const launch = await App.getLaunchUrl().catch(()=>null);
      if (launch && launch.url) await handleUrl(launch.url);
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
  setInterval(loadWeather, 15 * 60 * 1000);
  // Web app/PWA disabled by request.
  if (!IS_NATIVE && 'serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then(regs=>regs.forEach(r=>r.unregister())).catch(()=>{});
  }
  await setupNativeAuthCallback();
  checkForUpdates();
  // 處理 OAuth / Email 驗證 / 重設密碼回跳網址
  let callback = null;
  try { callback = await handleAuthCallbackUrl(window.location.href); } catch {}
  // Supabase session bridge (also covers reloads with an existing Supabase session)
  try {
    if (sb) {
      const { data } = await sb.auth.getSession();
      if (!_sessionBridged && data && data.session) {
        await bridgeSupabaseSession(data.session);
      }
      sb.auth.onAuthStateChange(async (_event, sess) => {
        if (sess && sess.access_token && !_sessionBridged) {
          try { await bridgeSupabaseSession(sess); } catch (e) { console.warn(e); }
        }
      });
    }
  } catch (e) {
    console.warn("Supabase session init failed", e);
  }
  if (callback && callback.ok) {
    closeAuth();
    try { history.replaceState(null, "", window.location.pathname); } catch {}
    if (callback.recovery) openResetPasswordModal("設定新密碼");
    else setNotice("登入成功。");
  }
  await sync();
  maybePromptNotification();
  // 3 秒同步
  clearInterval(poller);
  poller = setInterval(sync, 3000);
  // 30 秒檢查更新
  clearInterval(updatePoller);
  updatePoller = setInterval(()=>checkForUpdates(false), 30000);
}

document.addEventListener("DOMContentLoaded", init);



