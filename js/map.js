// =============================================================
// 高德地图封装：脚本加载、地图实例、POI 搜索、定位、覆盖物
// Key 由用户在设置页填写后存入 IndexedDB，不写死在代码里
// =============================================================

import { catById, guessCategory } from './config.js';
import { wgs84ToGcj02 } from './util.js';

let amapPromise = null;

// 动态加载高德 JS API 2.0（securityJsCode 必须在脚本加载前设置）
export function loadAMap(key, securityJsCode) {
  if (amapPromise) return amapPromise;
  amapPromise = new Promise((resolve, reject) => {
    if (globalThis.AMap) return resolve(window.AMap);
    if (securityJsCode) {
      window._AMapSecurityConfig = { securityJsCode };
    }
    const s = document.createElement('script');
    s.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(key || '')}`;
    s.onload = () => (window.AMap ? resolve(window.AMap) : reject(new Error('高德地图加载失败，请检查 Key 是否正确')));
    s.onerror = () => reject(new Error('高德脚本网络加载失败，请稍后重试'));
    document.head.appendChild(s);
    // 超时保护：脚本被墙或网络异常时不至于永远等待
    setTimeout(() => {
      if (!window.AMap) reject(new Error('高德地图加载超时，请检查网络'));
    }, 15000);
  });
  // 加载失败后清空缓存，允许用户改 Key 后重试
  amapPromise.catch(() => { amapPromise = null; });
  return amapPromise;
}

export function createMap(container) {
  return new window.AMap.Map(container, {
    zoom: 14,
    center: [116.397428, 39.90923], // 兜底中心点，定位成功后立即跳转
    viewMode: '2D',
  });
}

// -------------------------------------------------------------
// POI 搜索：优先围绕地图视野中心做周边搜索（50km），
// 周边没有结果时自动回退全国搜索（避免 IP 偏好导致的跨城市错乱）
// 返回 { list, nearby }，nearby=false 表示是回退的全国结果
// -------------------------------------------------------------
function normalizePois(pois = []) {
  return pois
    .filter((p) => p.location && Number.isFinite(+p.location.lng) && Number.isFinite(+p.location.lat))
    .map((p) => {
      const region = [p.pname, p.cityname, p.adname]
        .filter((v, i, a) => v && a.indexOf(v) === i)
        .join('');
      return {
        sourceId: p.id || null,
        name: p.name || '未命名地点',
        address: (region || '') + (p.address || ''),
        typeText: p.type || '',
        category: guessCategory(p.type || ''),
        lng: +p.location.lng,
        lat: +p.location.lat,
      };
    });
}

function rawSearch(ps, method, args) {
  return new Promise((resolve, reject) => {
    ps[method](...args, (status, result) => {
      if (status === 'complete') resolve(normalizePois(result.poiList?.pois));
      else if (status === 'no_data') resolve([]);
      else reject(new Error(result?.info || '搜索失败，请稍后重试'));
    });
  });
}

export async function searchPlace(keyword, center) {
  await new Promise((resolve) => window.AMap.plugin('AMap.PlaceSearch', resolve));
  const ps = new window.AMap.PlaceSearch({
    city: '全国',
    citylimit: false,
    pageSize: 20,
    pageIndex: 1,
  });
  const hasCenter = center && Number.isFinite(+center.lng) && Number.isFinite(+center.lat);
  if (hasCenter && typeof ps.searchNearBy === 'function') {
    const list = await rawSearch(ps, 'searchNearBy', [keyword, [+center.lng, +center.lat], 50000]);
    if (list.length) return { list, nearby: true };
    const nationwide = await rawSearch(ps, 'search', [keyword]);
    return { list: nationwide, nearby: false };
  }
  const list = await rawSearch(ps, 'search', [keyword]);
  return { list, nearby: false };
}

// -------------------------------------------------------------
// 定位：浏览器 Geolocation(WGS84) → 火星坐标(GCJ02)
// -------------------------------------------------------------
export function locateMe() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('当前浏览器不支持定位'));
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const g = wgs84ToGcj02(pos.coords.longitude, pos.coords.latitude);
        resolve({ lng: g.lng, lat: g.lat, accuracy: pos.coords.accuracy });
      },
      (err) => reject(new Error(({
        1: '定位权限被拒绝，请在 iPhone 设置 → Safari/此应用 中允许定位',
        2: '暂时获取不到位置，请稍后重试',
        3: '定位超时，请重试',
      })[err.code] || '定位失败')),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 },
    );
  });
}

// -------------------------------------------------------------
// 覆盖物绘制
// -------------------------------------------------------------
function spotMarkerContent(spot) {
  const cat = catById(spot.category);
  return `
    <div class="mk-wrap">
      ${spot.want ? '<i class="mk-want">⭐</i>' : ''}
      <div class="mk" style="--mk:${cat.color}"><span>${cat.icon}</span></div>
    </div>`;
}

// 绘制所有打卡点标记
export function drawSpots(map, spots, onClick) {
  if (!map) return;
  (map.__spotMarkers || []).forEach((m) => map.remove(m));
  map.__spotMarkers = spots
    .filter((s) => Number.isFinite(s.lng) && Number.isFinite(s.lat))
    .map((s) => {
      const m = new window.AMap.Marker({
        position: [s.lng, s.lat],
        content: spotMarkerContent(s),
        anchor: 'bottom-center',
        zIndex: 120,
      });
      m.__spotId = s.id;
      m.on('click', () => onClick(s.id));
      map.add(m);
      return m;
    });
}

// 绘制用户当前位置（蓝点）
export function drawUser(map, loc) {
  if (!map) return;
  if (map.__userMarker) { map.remove(map.__userMarker); map.__userMarker = null; }
  if (!loc) return;
  const m = new window.AMap.Marker({
    position: [loc.lng, loc.lat],
    content: '<div class="mk-user"><i></i></div>',
    anchor: 'center',
    zIndex: 110,
  });
  map.add(m);
  map.__userMarker = m;
}

// 绘制临时高亮点（搜索定位 / 查看位置）
export function drawTemp(map, loc) {
  if (!map || !loc) return;
  if (map.__tempMarker) { map.remove(map.__tempMarker); map.__tempMarker = null; }
  const m = new window.AMap.Marker({
    position: [loc.lng, loc.lat],
    content: '<div class="mk-temp"></div>',
    anchor: 'center',
    zIndex: 130,
  });
  map.add(m);
  map.__tempMarker = m;
  map.setZoomAndCenter(17, [loc.lng, loc.lat]);
}
