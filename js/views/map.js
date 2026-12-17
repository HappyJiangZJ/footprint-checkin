// =============================================================
// 地图页：POI 搜索、定位、地图中心选点、标记展示
// =============================================================

import { $, $$, esc, debounce, toast } from '../util.js';
import * as store from '../storage.js';
import { loadAMap, createMap, searchPlace, locateMe, drawSpots, drawUser, drawTemp } from '../map.js';
import { catById } from '../config.js';
import { openDraftSheet } from './form.js';
import { openDetailSheet } from './detail.js';

let map = null;
let userLoc = null;

// 一次性初始化（由 main.js 调用）
export function initView() {
  const input = $('#search-input');
  input.addEventListener('input', debounce(() => onSearch(input.value), 380));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { input.blur(); onSearch(input.value); }
  });
  $('#btn-locate').addEventListener('click', () => doLocate(true));
  $('#btn-pick').addEventListener('click', enterPick);
  $('#pick-cancel').addEventListener('click', exitPick);
  $('#pick-ok').addEventListener('click', confirmPick);
  $('#map-lock-btn').addEventListener('click', () => window.__goTab?.('settings'));
  window.addEventListener('data:changed', refreshSpots);
  boot();
}

// 高德在 Key 校验失败时不抛异常、只留空白，只能用检查清单引导排查
const ERR_DIAG = [
  '地图服务未能正常启动，请逐项检查：',
  '1. Key 和安全密钥 jscode 是否都填了——2021年12月后申请的 Key 必须配对填写 jscode，两者在高德控制台并排显示',
  '2. Key 的服务平台类型是否为「Web端(JS API)」，其他类型（Web服务/微信小程序等）无法用于网页地图',
  '3. 复制时是否混入空格、漏了字符',
  '4. 本机网络能否访问 webapi.amap.com',
  '修正后到设置页重新保存即可。',
].join('\n');

async function boot() {
  const cfg = await store.getSetting('amap');
  if (!cfg?.key) {
    showLock('还没有配置地图服务。需要先免费申请一个高德 Key，一分钟搞定。');
    return;
  }
  showMapLoading();
  let ready = false;
  try {
    await loadAMap(cfg.key, cfg.jscode);
    map = createMap(document.getElementById('map'));
    map.on('click', hideSearchPanel);
    map.on('complete', () => {
      ready = true;
      hideMapLoading();
      hideLock();
    });
    map.on('error', () => {
      hideMapLoading();
      showLock(ERR_DIAG);
    });
    // 超时兜底：脚本加载成功但 Key 无效时，地图永远不 complete
    setTimeout(() => {
      if (!ready && map) {
        hideMapLoading();
        showLock(ERR_DIAG);
      }
    }, 12000);
    refreshSpots();
    doLocate(false); // 静默定位，不打扰
  } catch (err) {
    hideMapLoading();
    showLock(err.message || '地图加载失败');
  }
}

function showMapLoading() {
  $('#map-loading').hidden = false;
}

function hideMapLoading() {
  $('#map-loading').hidden = true;
}

function showLock(msg) {
  $('#map-lock').hidden = false;
  $('#map-lock-msg').textContent = msg;
}

function hideLock() {
  $('#map-lock').hidden = true;
}

async function refreshSpots() {
  if (!map) return;
  const spots = await store.listSpots();
  drawSpots(map, spots, (id) => openDetailSheet(id));
}

// -------------------------------------------------------------
// POI 搜索
// -------------------------------------------------------------
async function onSearch(kw) {
  kw = (kw || '').trim();
  const panel = $('#search-panel');
  if (!map || kw.length < 2) { hideSearchPanel(); return; }
  panel.hidden = false;
  panel.innerHTML = '<div class="sr-loading">搜索中…</div>';
  try {
    // 以当前地图视野为中心搜索周边，拖动地图即可切换搜索范围
    const c = map.getCenter();
    const { list: pois, nearby } = await searchPlace(kw, { lng: +c.lng, lat: +c.lat });
    if (!pois.length) {
      panel.innerHTML = '<div class="sr-loading">没有找到相关地点，换个关键词试试</div>';
      return;
    }
    panel.innerHTML = (nearby ? '' : '<div class="sr-hint">📍 附近未找到，以下为全国结果</div>')
      + pois.map((p, i) => {
        const cat = catById(p.category);
        return `
          <div class="sr-item" data-i="${i}">
            <div class="sr-main">
              <div class="sr-name">${esc(p.name)}</div>
              <div class="sr-addr">${esc(p.address || '暂无地址信息')}</div>
            </div>
            <span class="chip sm" style="--c:${cat.color}">${cat.icon} ${cat.name}</span>
          </div>`;
      }).join('');
    $$('.sr-item', panel).forEach((item) => {
      item.addEventListener('click', () => {
        const poi = pois[+item.dataset.i];
        $('#search-input').value = poi.name;
        $('#search-input').blur();
        hideSearchPanel();
        drawTemp(map, poi); // 地图飞过去并高亮
        openDraftSheet({ ...poi, source: 'search' });
      });
    });
  } catch (e) {
    panel.innerHTML = `<div class="sr-loading">${esc(e.message)}</div>`;
  }
}

function hideSearchPanel() {
  const p = $('#search-panel');
  p.hidden = true;
  p.innerHTML = '';
}

// -------------------------------------------------------------
// 定位
// -------------------------------------------------------------
async function doLocate(interactive) {
  if (!map) return;
  try {
    userLoc = await locateMe();
    drawUser(map, userLoc);
    map.setZoomAndCenter(16, [userLoc.lng, userLoc.lat]);
    if (interactive) toast('已定位到当前位置 📍');
  } catch (e) {
    // 静默失败也提示一次：定位影响搜索的周边偏好，值得让用户知道
    toast(interactive ? e.message : '未获取到定位，搜索将以当前地图视野为中心');
  }
}

// -------------------------------------------------------------
// 地图中心选点（像微信"发送位置"那样）
// -------------------------------------------------------------
function enterPick() {
  if (!map) return toast('地图未就绪，请先完成设置');
  $('#center-pin').hidden = false;
  $('#pick-bar').hidden = false;
}

function exitPick() {
  $('#center-pin').hidden = true;
  $('#pick-bar').hidden = true;
}

function confirmPick() {
  const c = map.getCenter();
  const draft = {
    name: '',
    address: '',
    category: 'food',
    lng: +c.lng,
    lat: +c.lat,
    sourceId: null,
    manual: true,
  };
  exitPick();
  openDraftSheet(draft);
}

// 供详情页"在地图上查看"等处调用
export function focusOn(loc) {
  if (!map) { toast('地图未启用，请先在设置中配置高德 Key'); return; }
  drawTemp(map, loc);
}

export function activate() {
  /* 地图常驻后台，无需处理 */
}
