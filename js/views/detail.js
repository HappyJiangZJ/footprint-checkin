// =============================================================
// 地点详情面板：统计、打卡历史、编辑 / 删除
// =============================================================

import { $, esc, toast, openSheet, confirmSheet, starsHtml, fmtDate } from '../util.js';
import * as store from '../storage.js';
import { catById } from '../config.js';
import { openCheckinSheet, openEditSheet } from './form.js';
import { focusOn } from './map.js';

export async function openDetailSheet(spotId) {
  const spot = await store.getSpot(spotId);
  if (!spot) return toast('地点不存在，可能已被删除');

  const checkins = await store.listCheckins(spotId);
  const cat = catById(spot.category);
  const avg = checkins.length
    ? checkins.reduce((sum, c) => sum + (c.rating || 0), 0) / checkins.length
    : 0;

  // 预加载照片对象 URL
  const history = await Promise.all(checkins.map(async (c) => ({
    ...c,
    urls: (await Promise.all((c.photoIds || []).map((id) => store.photoURL(id)))).filter(Boolean),
  })));

  const s = openSheet(`
    <div class="sheet-grab"></div>
    <div class="sheet-head">
      <h3 class="dt-title">
        <span class="chip" style="--c:${cat.color}">${cat.icon} ${cat.name}</span>${esc(spot.name)}
      </h3>
      <button class="sheet-close">✕</button>
    </div>
    <div class="sheet-body">
      ${spot.address ? `<p class="dt-addr">📍 ${esc(spot.address)}</p>` : ''}
      ${spot.want && spot.note ? `<p class="dt-note">📝 ${esc(spot.note)}</p>` : ''}
      <div class="dt-stats">
        ${checkins.length
          ? `<div>${starsHtml(avg)}<em>${avg.toFixed(1)}</em><span>· 共 ${checkins.length} 次打卡</span></div>`
          : '<div class="dt-none">这个地点还没有打卡记录</div>'}
      </div>
      <div class="row-btns dt-actions">
        <button class="btn primary sm" data-act="checkin">📝 打卡</button>
        <button class="btn ${spot.want ? 'on' : 'ghost'} sm" data-act="want">${spot.want ? '⭐ 已想去' : '☆ 想去'}</button>
        <button class="btn ghost sm" data-act="map">📍 地图</button>
      </div>
      ${history.length ? `
        <h4 class="dt-sub">打卡历史</h4>
        <div class="dt-history">
          ${history.map((c) => `
            <div class="dt-checkin">
              <div class="dt-ci-head">
                <span class="dt-date">${fmtDate(c.createdAt, true)}</span>
                ${starsHtml(c.rating)}
                <button class="icon-btn del-ci" data-id="${c.id}" title="删除这条记录">🗑</button>
              </div>
              ${c.comment ? `<p class="dt-comment">${esc(c.comment)}</p>` : ''}
              ${c.urls.length ? `<div class="dt-photos">${c.urls.map((u) => `<img src="${u}" alt="打卡照片">`).join('')}</div>` : ''}
            </div>`).join('')}
        </div>` : ''}
    </div>
    <div class="sheet-foot row-btns">
      <button class="btn ghost sm" data-act="edit">✏️ 编辑资料</button>
      <button class="btn danger sm" data-act="del">🗑 删除地点</button>
    </div>`);

  s.root.addEventListener('click', async (e) => {
    // 删除单条打卡记录
    const delBtn = e.target.closest('.del-ci');
    if (delBtn) {
      const ok = await confirmSheet('删除这条打卡记录？其照片也会一并删除。', { danger: true, okText: '删除' });
      if (!ok) return;
      await store.deleteCheckin(delBtn.dataset.id);
      s.close();
      toast('已删除该条记录');
      openDetailSheet(spotId); // 重新打开以刷新
      return;
    }

    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === 'checkin') {
      s.close();
      openCheckinSheet({ spotId });
    } else if (act === 'want') {
      await store.saveSpot({ ...spot, want: !spot.want });
      s.close();
      toast(spot.want ? '已移出想去清单' : '已加入想去清单 ⭐');
    } else if (act === 'map') {
      s.close();
      window.__goTab?.('map');
      focusOn(spot);
    } else if (act === 'edit') {
      s.close();
      openEditSheet(spot);
    } else if (act === 'del') {
      const ok = await confirmSheet(
        `删除「${spot.name}」及其全部打卡记录和照片？此操作不可恢复。`,
        { danger: true, okText: '删除' },
      );
      if (!ok) return;
      await store.deleteSpot(spotId);
      s.close();
      toast('已删除');
    }
  });
}
