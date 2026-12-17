// =============================================================
// 全局配置 —— 后续迭代的大部分扩展点都集中在这个文件
// =============================================================

export const APP_NAME = '足迹打卡';
export const APP_VERSION = '1.0.0';

// 数据库名与结构版本：数据结构变化时把 DB_VERSION + 1，
// 并在 storage.js 的 onupgradeneeded 里追加对应的迁移分支
export const DB_NAME = 'footprint-checkin';
export const DB_VERSION = 1;

// -------------------------------------------------------------
// 打卡点类型：以后想加「酒店」「展览」等新分类，
// 只需在这里加一行，所有界面（地图标记、筛选、表单）自动适配
// -------------------------------------------------------------
export const CATEGORIES = [
  { id: 'scenic', name: '景点', icon: '🏞️', color: '#1fa184' },
  { id: 'food', name: '美食', icon: '🍜', color: '#f2884b' },
  { id: 'bar', name: '酒馆', icon: '🍺', color: '#8f6fe8' },
];

export function catById(id) {
  return CATEGORIES.find((c) => c.id === id)
    || { id: id || 'other', name: '其他', icon: '📌', color: '#8a8f99' };
}

// 高德 POI 类型文本 → 应用内分类的粗略映射，
// 用于搜索结果、地图选点的默认分类（用户可随时改）
export function guessCategory(amapType = '') {
  const t = String(amapType);
  if (/酒吧|酒馆|清吧|精酿|Livehouse|夜总会|KTV/.test(t)) return 'bar';
  if (/餐饮|餐厅|小吃|快餐|糕点|甜品|咖啡|茶艺|冷饮|美食/.test(t)) return 'food';
  if (/风景名胜|公园|广场|旅游|景点|博物馆|文物|宗教|植物园|动物园/.test(t)) return 'scenic';
  return 'food'; // 探店场景下默认猜美食
}
