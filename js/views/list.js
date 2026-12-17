// =============================================================
// 记录页：已打卡地点列表，按类型筛选
// =============================================================

import { $, $$, esc, starsHtml, fmtDate } from '../util.js';
import * as store from '../storage.js';
import { CATEGORIES, catById } from '../config.js';
import { openDetailSheet } from './detail.js';

let filter = 'all';

export async function activate() {
  const root = $('#list-root');
  const spots = (await store.listSpotsWithStats()).filter((sp) => sp.count > 0);
  const shown = filter === 'all' ? spots : spots.filter((sp) => sp.category === filter);
  const counts = { all: spots.length };
  CATEGORIES.forEach((c) => { counts[c.id] = spots.filter((sp) => sp.category === c.id).length; });

  root.innerHTML = `
    <h2 class="page-title">我的记录</h2>
    <div class="seg">
      ${[{ id: 'all', name: '全部' }, ...CATEGORIES].map((c) => `
        <button class="seg-item ${filter === c.id ? 'on' : ''}" data-f="${c.id}">
          ${c.name}${c.id !== 'all' && counts[c.id] ? `<i> ${counts[c.id]}</i>` : ''}
        </button>`).join('')}
    </div>
    ${shown.length
      ? `<div class="cards">${shown.map(cardHTML).join('')}</div>`
      : `<div class="empty">
           <div class="empty-ico">🗓️</div>
           <p>${filter === 'all' ? '还没有打卡记录' : '这个分类下还没有打卡'}</p>
           <p class="empty-sub">去地图页搜索地点，或点「＋」在地图上选点打卡</p>
         </div>`}`;

  $$('.seg-item', root).forEach((b) => b.addEventListener('click', () => {
    filter = b.dataset.f;
    activate();
  }));
  $$('.card', root).forEach((cEl) => cEl.addEventListener('click', () => openDetailSheet(cEl.dataset.id)));

  // 异步填充封面照片
  $$('[data-cover]:not([data-cover=""])', root).forEach(async (cEl) => {
    const url = await store.photoURL(cEl.dataset.cover);
    const img = $('.card-thumb img', cEl);
    if (url && img) {
      img.src = url;
      img.classList.add('has');
      cEl.querySelector('.card-thumb')?.classList.add('img-ready');
    }
  });
}

function cardHTML(sp) {
  const cat = catById(sp.category);
  return `
    <div class="card" data-id="${sp.id}" data-cover="${sp.coverPhotoId || ''}">
      <div class="card-thumb" style="--c:${cat.color}">
        ${sp.coverPhotoId ? '<img alt="">' : `<span>${cat.icon}</span>`}
      </div>
      <div class="card-main">
        <div class="card-name">${esc(sp.name)}</div>
        <div class="card-meta">
          <span class="chip sm" style="--c:${cat.color}">${cat.icon} ${cat.name}</span>
          ${starsHtml(sp.avg)}<em>${sp.count} 次</em>
        </div>
        <div class="card-date">最近打卡 ${fmtDate(sp.lastAt)}</div>
      </div>
      ${sp.want ? '<span class="card-want" title="在想去清单">⭐</span>' : ''}
    </div>`;
}

export function onDataChanged() {
  activate();
}
