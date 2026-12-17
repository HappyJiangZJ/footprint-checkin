// =============================================================
// 应用入口：初始化存储、绑定标签栏、注册 Service Worker
// =============================================================

import { $$ } from './util.js';
import { openDB } from './storage.js';
import * as mapView from './views/map.js';
import * as listView from './views/list.js';
import * as wishView from './views/wishlist.js';
import * as setView from './views/settings.js';

const views = {
  map: mapView,
  list: listView,
  wishlist: wishView,
  settings: setView,
};

let current = null;

// 供跨视图跳转使用（如地图锁定层 → 设置页）
window.__goTab = goTab;

async function init() {
  await openDB();

  $$('#tabbar .tab').forEach((t) => t.addEventListener('click', () => goTab(t.dataset.view)));

  // 数据变化时刷新当前视图（地图视图自己监听，用于重绘标记）
  document.addEventListener('data:changed', () => {
    if (current && current !== 'map') views[current]?.onDataChanged?.();
  });

  mapView.initView(); // 地图页一次性绑定 + 启动
  goTab('map');

  // Service Worker：静态资源离线缓存（file:// 协议下不注册）
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('./sw.js').catch(() => { /* 离线能力可选 */ });
  }
}

function goTab(name) {
  if (!views[name]) return;
  current = name;
  $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.view === name));
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${name}`));
  views[name].activate?.();
}

init();
