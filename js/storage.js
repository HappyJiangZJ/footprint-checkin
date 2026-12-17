// =============================================================
// 数据层：IndexedDB 本地存储
//   spots    打卡点（含"想去"标记）
//   checkins 打卡记录（一个点可多次打卡）
//   photos   照片（Blob 直接入库）
//   settings 键值设置（高德 Key 等）
// 所有写操作完成后广播 data:changed 事件，各视图自行刷新
// =============================================================

import { DB_NAME, DB_VERSION, APP_NAME } from './config.js';
import { uuid, haversine, blobToDataURL, dataURLToBlob } from './util.js';

let dbPromise = null;

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = req.result;
      const old = e.oldVersion;
      // ---- 数据结构升级入口：未来版本在这里追加 if (old < 2) {...} ----
      if (old < 1) {
        const spots = db.createObjectStore('spots', { keyPath: 'id' });
        spots.createIndex('want', 'want');
        const checkins = db.createObjectStore('checkins', { keyPath: 'id' });
        checkins.createIndex('spotId', 'spotId');
        checkins.createIndex('createdAt', 'createdAt');
        const photos = db.createObjectStore('photos', { keyPath: 'id' });
        photos.createIndex('spotId', 'spotId');
        db.createObjectStore('settings', { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

// ---- IndexedDB 请求/事务 Promise 化 ----
const pr = (req) => new Promise((res, rej) => {
  req.onsuccess = () => res(req.result);
  req.onerror = () => rej(req.error);
});

const done = (tx) => new Promise((res, rej) => {
  tx.oncomplete = res;
  tx.onerror = () => rej(tx.error);
  tx.onabort = () => rej(tx.error);
});

export function emitChange() {
  window.dispatchEvent(new CustomEvent('data:changed'));
}

// -------------------------------------------------------------
// 设置
// -------------------------------------------------------------
export async function getSetting(key, fallback = null) {
  const db = await openDB();
  const row = await pr(db.transaction('settings').objectStore('settings').get(key));
  return row ? row.value : fallback;
}

export async function setSetting(key, value) {
  const db = await openDB();
  await pr(db.transaction('settings', 'readwrite').objectStore('settings').put({ key, value }));
}

// -------------------------------------------------------------
// 打卡点
// -------------------------------------------------------------
export async function listSpots() {
  const db = await openDB();
  return pr(db.transaction('spots').objectStore('spots').getAll());
}

export async function getSpot(id) {
  const db = await openDB();
  return pr(db.transaction('spots').objectStore('spots').get(id));
}

// 新建（无 id）或更新（有 id）打卡点
export async function saveSpot(spot) {
  const db = await openDB();
  const now = Date.now();
  const data = {
    id: uuid(),
    name: '',
    category: 'food',
    lng: null,
    lat: null,
    address: '',
    note: '',        // 想去时的备注
    want: false,     // 是否在"想去"清单
    sourceId: null,  // 高德 POI id，用于去重
    source: 'manual',
    createdAt: now,
    updatedAt: now,
    ...spot,
    updatedAt: now,
  };
  await pr(db.transaction('spots', 'readwrite').objectStore('spots').put(data));
  emitChange();
  return data;
}

// 级联删除：打卡点 + 其打卡记录 + 照片
export async function deleteSpot(spotId) {
  const db = await openDB();
  const tx = db.transaction(['spots', 'checkins', 'photos'], 'readwrite');
  const checkinIds = await pr(tx.objectStore('checkins').index('spotId').getAllKeys());
  const photoIds = await pr(tx.objectStore('photos').index('spotId').getAllKeys());
  tx.objectStore('spots').delete(spotId);
  checkinIds.forEach((id) => tx.objectStore('checkins').delete(id));
  photoIds.forEach((id) => tx.objectStore('photos').delete(id));
  await done(tx);
  emitChange();
}

// 判断某个地点是否已存在（同一 POI，或同名且相距 60 米内），避免重复建档
export async function findExistingSpot({ sourceId, name, lng, lat }) {
  const spots = await listSpots();
  if (sourceId) {
    const hit = spots.find((s) => s.sourceId === sourceId);
    if (hit) return hit;
  }
  if (name && lng != null && lat != null) {
    return spots.find((s) => s.name === name && haversine(s.lng, s.lat, lng, lat) < 60) || null;
  }
  return null;
}

// -------------------------------------------------------------
// 打卡记录
// -------------------------------------------------------------
export async function addCheckin({ spotId, rating, comment = '', photoIds = [], createdAt = Date.now() }) {
  const db = await openDB();
  const c = { id: uuid(), spotId, rating, comment, photoIds, createdAt };
  await pr(db.transaction('checkins', 'readwrite').objectStore('checkins').put(c));
  // 打卡完成后自动移出"想去"
  const spot = await getSpot(spotId);
  if (spot && spot.want) {
    await saveSpot({ ...spot, want: false });
  }
  emitChange();
  return c;
}

export async function listCheckins(spotId) {
  const db = await openDB();
  const list = await pr(db.transaction('checkins').objectStore('checkins').index('spotId').getAll(spotId));
  return list.sort((a, b) => b.createdAt - a.createdAt);
}

export async function allCheckins() {
  const db = await openDB();
  return pr(db.transaction('checkins').objectStore('checkins').getAll());
}

export async function deleteCheckin(checkinId) {
  const db = await openDB();
  const tx = db.transaction(['checkins', 'photos'], 'readwrite');
  const c = await pr(tx.objectStore('checkins').get(checkinId));
  if (!c) { await done(tx); return; }
  tx.objectStore('checkins').delete(checkinId);
  (c.photoIds || []).forEach((pid) => tx.objectStore('photos').delete(pid));
  await done(tx);
  emitChange();
}

// -------------------------------------------------------------
// 照片
// -------------------------------------------------------------
export async function addPhoto(spotId, blob) {
  const db = await openDB();
  const id = uuid();
  await pr(db.transaction('photos', 'readwrite').objectStore('photos').put({
    id, spotId, blob, createdAt: Date.now(),
  }));
  return id;
}

export async function getPhotoBlob(id) {
  const db = await openDB();
  const row = await pr(db.transaction('photos').objectStore('photos').get(id));
  return row ? row.blob : null;
}

// 对象 URL 缓存：同一个照片 id 只创建一次
const urlCache = new Map();
export async function photoURL(id) {
  if (!id) return null;
  if (urlCache.has(id)) return urlCache.get(id);
  const blob = await getPhotoBlob(id);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  urlCache.set(id, url);
  return url;
}

// -------------------------------------------------------------
// 列表聚合：打卡点 + 统计（次数、平均分、最近打卡、封面照片）
// -------------------------------------------------------------
export async function listSpotsWithStats() {
  const [spots, checkins] = await Promise.all([listSpots(), allCheckins()]);
  checkins.sort((a, b) => b.createdAt - a.createdAt);
  const map = new Map(spots.map((s) => [s.id, {
    ...s, count: 0, sum: 0, lastAt: 0, coverPhotoId: null,
  }]));
  for (const c of checkins) {
    const s = map.get(c.spotId);
    if (!s) continue;
    s.count += 1;
    s.sum += c.rating || 0;
    s.lastAt = Math.max(s.lastAt, c.createdAt);
    if (!s.coverPhotoId && c.photoIds?.length) s.coverPhotoId = c.photoIds[0];
  }
  return [...map.values()]
    .map((s) => ({ ...s, avg: s.count ? s.sum / s.count : 0 }))
    .sort((a, b) => (b.lastAt || b.updatedAt || 0) - (a.lastAt || a.updatedAt || 0));
}

// -------------------------------------------------------------
// 备份导出 / 导入（照片转 Base64，跨设备迁移可用）
// -------------------------------------------------------------
export async function exportAll() {
  const db = await openDB();
  const spots = await pr(db.transaction('spots').objectStore('spots').getAll());
  const checkins = await pr(db.transaction('checkins').objectStore('checkins').getAll());
  const photos = await pr(db.transaction('photos').objectStore('photos').getAll());
  const settings = await pr(db.transaction('settings').objectStore('settings').getAll());
  const photosOut = await Promise.all(photos.map(async (p) => ({
    id: p.id,
    spotId: p.spotId,
    createdAt: p.createdAt,
    data: await blobToDataURL(p.blob),
  })));
  return {
    app: APP_NAME,
    schema: DB_VERSION,
    exportedAt: new Date().toISOString(),
    spots,
    checkins,
    photos: photosOut,
    settings,
  };
}

export async function importAll(data, { replace = true } = {}) {
  if (!data || !Array.isArray(data.spots) || !Array.isArray(data.checkins)) {
    throw new Error('备份文件格式不正确');
  }
  const db = await openDB();
  const stores = ['spots', 'checkins', 'photos', 'settings'];
  const tx = db.transaction(stores, 'readwrite');
  if (replace) stores.forEach((name) => tx.objectStore(name).clear());
  data.spots.forEach((s) => tx.objectStore('spots').put(s));
  data.checkins.forEach((c) => tx.objectStore('checkins').put(c));
  (data.photos || []).forEach((p) => tx.objectStore('photos').put({
    id: p.id, spotId: p.spotId, createdAt: p.createdAt, blob: dataURLToBlob(p.data),
  }));
  (data.settings || []).forEach((kv) => tx.objectStore('settings').put(kv));
  await done(tx);
  urlCache.clear();
  emitChange();
}

export async function clearAllData() {
  const db = await openDB();
  const stores = ['spots', 'checkins', 'photos', 'settings'];
  const tx = db.transaction(stores, 'readwrite');
  stores.forEach((name) => tx.objectStore(name).clear());
  await done(tx);
  urlCache.clear();
  emitChange();
}
