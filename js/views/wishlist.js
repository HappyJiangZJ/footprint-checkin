// =============================================================
// 想去页：想去的地点清单，按类型筛选
// =============================================================

import { $, $$, esc, fmtDate, toast } from '../util.js';
import * as store from '../storage.js';
import { CATEGORIES, catById } from '../config.js';
import { openCheckinSheet } from './form.js';
import { openDetailSheet } from './detail.js';

let filter = 'all';

export async function activate() {
  const root = $('#wish-root');
  const all = (await store.listSpotsWithStats()).filter((sp) => sp.want);
  const shown = filter === 'all' ? all : all.filter((sp) => sp.category === filter);

  root.innerHTML = `
    <h2 class="page-title">想去清单</h2>
    <div class="seg">
      ${[{ id: 'all', name: '全部' }, ...CATEGORIES].map((c) => `
        <button class="seg-item ${filter === c.id ? 'on' : ''}" data-f="${c.id}">${c.name}</button>`).join('')}
    </div>
    ${shown.length
      ? `<div class="cards">${shown.map(cardHTML).join('')}</div>`
      : `<div class="empty">
           <div class="empty-ico">⭐</div>
           <p>还没有想去的地点</p>
           <p class="empty-sub">在地图上搜索地点，点「⭐ 加入想去」，把下一站记在这里</p>
         </div>`}`;

  $$('.seg-item', root).forEach((b) => b.addEventListener('click', () => {
    filter = b.dataset.f;
    activate();
  }));

  $$('.card', root).forEach((cEl) => {
    const id = cEl.dataset.id;
    cEl.addEventListener('click', (e) => {
      const act = e.target.closest('[data-wact]')?.dataset.wact;
      if (act === 'checkin') {
        openCheckinSheet({ spotId: id }); // 保存打卡时会自动移出想去
      } else if (act === 'remove') {
        store.getSpot(id).then((sp) => sp && store.saveSpot({ ...sp, want: false }))
          .then(() => toast('已移出想去清单'));
      } else {
        openDetailSheet(id);
      }
    });
  });
}

function cardHTML(sp) {
  const cat = catById(sp.category);
  return `
    <div class="card wish" data-id="${sp.id}">
      <div class="card-thumb" style="--c:${cat.color}"><span>${cat.icon}</span></div>
      <div class="card-main">
        <div class="card-name">${esc(sp.name)}</div>
        ${sp.address ? `<div class="card-sub">${esc(sp.address)}</div>` : ''}
        ${sp.note ? `<div class="card-note">📝 ${esc(sp.note)}</div>` : ''}
        <div class="card-date">记录于 ${fmtDate(sp.createdAt)}</div>
        <div class="row-btns wish-btns">
          <button class="btn primary sm" data-wact="checkin">去打卡</button>
          <button class="btn ghost sm" data-wact="remove">移除</button>
        </div>
      </div>
    </div>`;
}

export function onDataChanged() {
  activate();
}
