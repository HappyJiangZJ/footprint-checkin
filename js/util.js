// =============================================================
// 通用工具函数（纯函数为主，不在模块顶层访问 DOM）
// =============================================================

export function $(sel, root = document) {
  return root.querySelector(sel);
}

export function $$(sel, root = document) {
  return [...root.querySelectorAll(sel)];
}

// 用 HTML 字符串创建元素
export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = String(html).trim();
  return t.content.firstElementChild;
}

// 转义用户输入，防止插入 HTML 时破坏结构
export function esc(s = '') {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

export function uuid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

export function fmtDate(ts, withTime = false) {
  if (!ts) return '';
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, '0');
  const date = `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())}`;
  return withTime ? `${date} ${p(d.getHours())}:${p(d.getMinutes())}` : date;
}

export function debounce(fn, ms = 350) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

// -------------------------------------------------------------
// 提示气泡
// -------------------------------------------------------------
export function toast(msg, ms = 2200) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const t = el(`<div class="toast">${esc(msg)}</div>`);
  root.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => {
    t.classList.remove('show');
    setTimeout(() => t.remove(), 320);
  }, ms);
}

// -------------------------------------------------------------
// 底部弹出面板（iOS Sheet 风格），支持叠放
// -------------------------------------------------------------
export function openSheet(html, opts = {}) {
  const wrap = el(`
    <div class="sheet-wrap">
      <div class="sheet-backdrop"></div>
      <div class="sheet" role="dialog">${html}</div>
    </div>`);
  document.body.appendChild(wrap);
  requestAnimationFrame(() => wrap.classList.add('open'));

  const api = {
    root: wrap,
    sheet: wrap.querySelector('.sheet'),
    close() {
      if (api.closed) return;
      api.closed = true;
      wrap.classList.remove('open');
      setTimeout(() => wrap.remove(), 280);
      const i = sheetStack.indexOf(api);
      if (i > -1) sheetStack.splice(i, 1);
    },
    closed: false,
  };
  if (opts.closable !== false) {
    wrap.querySelector('.sheet-backdrop').addEventListener('click', api.close);
    wrap.querySelector('.sheet-close')?.addEventListener('click', api.close);
  }
  sheetStack.push(api);
  return api;
}

const sheetStack = [];

export function closeAllSheets() {
  [...sheetStack].forEach((s) => s.close());
}

// 确认弹窗（替代 window.confirm，PWA 全屏模式下体验更好）
export function confirmSheet(message, { title = '请确认', okText = '确定', danger = false } = {}) {
  return new Promise((resolve) => {
    const s = openSheet(`
      <div class="sheet-pad">
        <h3 class="confirm-title">${esc(title)}</h3>
        <p class="confirm-msg">${esc(message)}</p>
        <div class="row-btns">
          <button class="btn ghost" data-act="no">取消</button>
          <button class="btn ${danger ? 'danger' : 'primary'}" data-act="yes">${esc(okText)}</button>
        </div>
      </div>`);
    s.root.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      s.close();
      resolve(btn.dataset.act === 'yes');
    });
  });
}

// -------------------------------------------------------------
// 星级显示 / 星级输入
// -------------------------------------------------------------
export function starsHtml(rating = 0) {
  let s = '';
  const r = Math.round(rating);
  for (let i = 1; i <= 5; i++) s += `<span class="star ${i <= r ? 'on' : ''}">★</span>`;
  return `<span class="stars">${s}</span>`;
}

// -------------------------------------------------------------
// 坐标：WGS84（GPS 原始坐标）→ GCJ02（高德/国标火星坐标）
// iPhone 浏览器定位返回 WGS84，显示到高德地图前必须转换
// -------------------------------------------------------------
const PI = Math.PI;
const EARTH_A = 6378245.0;
const EE = 0.00669342162296594323;

function outOfChina(lng, lat) {
  return lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271;
}

function tfLat(x, y) {
  let ret = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
  ret += (20 * Math.sin(6 * x * PI) + 20 * Math.sin(2 * x * PI)) * 2 / 3;
  ret += (20 * Math.sin(y * PI) + 40 * Math.sin(y / 3 * PI)) * 2 / 3;
  ret += (160 * Math.sin(y / 12 * PI) + 320 * Math.sin(y * PI / 30)) * 2 / 3;
  return ret;
}

function tfLng(x, y) {
  let ret = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
  ret += (20 * Math.sin(6 * x * PI) + 20 * Math.sin(2 * x * PI)) * 2 / 3;
  ret += (20 * Math.sin(x * PI) + 40 * Math.sin(x / 3 * PI)) * 2 / 3;
  ret += (150 * Math.sin(x / 12 * PI) + 300 * Math.sin(x / 30 * PI)) * 2 / 3;
  return ret;
}

export function wgs84ToGcj02(lng, lat) {
  if (outOfChina(lng, lat)) return { lng, lat };
  let dLat = tfLat(lng - 105, lat - 35);
  let dLng = tfLng(lng - 105, lat - 35);
  const radLat = (lat / 180) * PI;
  let magic = Math.sin(radLat);
  magic = 1 - EE * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  dLat = (dLat * 180) / ((EARTH_A * (1 - EE)) / (magic * sqrtMagic) * PI);
  dLng = (dLng * 180) / (EARTH_A / sqrtMagic * Math.cos(radLat) * PI);
  return { lng: lng + dLng, lat: lat + dLat };
}

// 两点球面距离（米）
export function haversine(lng1, lat1, lng2, lat2) {
  const rad = (d) => (d * PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// -------------------------------------------------------------
// 照片压缩：iPhone 原图动辄 4-8MB，入库前压到长边 1280 的 JPEG
// -------------------------------------------------------------
async function decodeImage(file) {
  if (globalThis.createImageBitmap) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { /* 忽略，走后备 */ }
    try { return await createImageBitmap(file); } catch (e) { /* 忽略，走后备 */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function compressImage(file, maxSide = 1280, quality = 0.82) {
  const bmp = await decodeImage(file);
  const w = bmp.width || bmp.naturalWidth;
  const h = bmp.height || bmp.naturalHeight;
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('照片压缩失败'))),
      'image/jpeg',
      quality,
    );
  });
}

// -------------------------------------------------------------
// Blob ↔ Base64（用于备份导出/导入）
// -------------------------------------------------------------
export function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

export function dataURLToBlob(dataURL) {
  const [head, body] = String(dataURL).split(',');
  const mime = /data:(.*?)(;|$)/.exec(head)?.[1] || 'image/jpeg';
  const bin = atob(body);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}
